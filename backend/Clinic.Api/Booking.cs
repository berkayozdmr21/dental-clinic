using Microsoft.EntityFrameworkCore;

namespace Clinic.Api;

public class BookingException(string message, int status = 409) : Exception(message)
{
    public int Status { get; } = status;
}

public record Slot(string Time, List<int> DoctorIds);
public record DayAvailability(DateOnly Date, bool IsClosed, List<Slot> Slots);

public record BookingRequest(
    int ServiceId, int? DoctorId, DateOnly Date, int StartMinute,
    int? PatientId, string PatientName, string PatientPhone, string Note, string Source, bool ByStaff, int? FamilyMemberId = null);

/// <summary>Aynı anda gelen iki isteğin aynı saati kapmasını engeller (tek sunucu için).</summary>
public class BookingLock
{
    public SemaphoreSlim Gate { get; } = new(1, 1);
}

public class BookingService(ClinicDb db, ClinicClock clock, BookingLock bookingLock)
{
    public async Task<List<DayAvailability>> GetAvailabilityAsync(
        int serviceId, int? doctorId, DateOnly from, int days, int? ignoreId = null)
    {
        // ignoreId: ertelenen randevu kendi saatini dolu göstermesin.
        var service = await db.Services.FirstOrDefaultAsync(s => s.Id == serviceId && (s.Active || ignoreId != null))
                      ?? throw new BookingException("Tedavi bulunamadı.", 404);
        var doctorIds = await db.Doctors.Where(d => d.Active && (doctorId == null || d.Id == doctorId))
            .OrderBy(d => d.Id).Select(d => d.Id).ToListAsync();
        var week = await db.WorkingDays.ToDictionaryAsync(d => d.Day);

        var to = from.AddDays(days - 1);
        var appointments = await db.Appointments
            .Where(a => a.Date >= from && a.Date <= to && a.Status != AppointmentStatus.Cancelled
                        && a.Id != (ignoreId ?? 0)).ToListAsync();
        var offs = await db.TimeOffs.Where(t => t.Date >= from && t.Date <= to).ToListAsync();

        var today = clock.Today;
        var result = new List<DayAvailability>();
        for (var date = from; date <= to; date = date.AddDays(1))
        {
            var day = week[date.DayOfWeek];
            var bookable = date >= today && date <= today.AddDays(Scheduling.MaxDaysAhead);
            var byStart = new SortedDictionary<int, List<int>>();
            if (bookable && !day.IsClosed)
            {
                var earliest = date == today ? clock.MinuteOfDay + 1 : 0;
                foreach (var id in doctorIds)
                {
                    var busy = appointments.Where(a => a.Date == date && a.DoctorId == id)
                        .Select(a => (a.StartMinute, a.EndMinute))
                        .Concat(offs.Where(o => o.Date == date && (o.DoctorId == null || o.DoctorId == id))
                            .Select(o => (o.StartMinute, o.EndMinute)))
                        .ToList();
                    foreach (var start in Scheduling.FreeStarts(day, service.DurationMinutes, busy, earliest))
                    {
                        if (!byStart.TryGetValue(start, out var list)) byStart[start] = list = [];
                        list.Add(id);
                    }
                }
            }
            var clinicClosed = day.IsClosed || offs.Any(o => o.Date == date && o.DoctorId == null
                                                             && o.StartMinute <= day.OpenMinute && o.EndMinute >= day.CloseMinute);
            result.Add(new DayAvailability(date, clinicClosed,
                byStart.Select(kv => new Slot(Scheduling.Format(kv.Key), kv.Value)).ToList()));
        }
        return result;
    }

    public async Task<Appointment> BookAsync(BookingRequest r)
    {
        await bookingLock.Gate.WaitAsync();
        try
        {
            var day = (await GetAvailabilityAsync(r.ServiceId, r.DoctorId, r.Date, 1))[0];
            var time = Scheduling.Format(r.StartMinute);
            var slot = day.Slots.FirstOrDefault(s => s.Time == time)
                       ?? throw new BookingException("Bu saat artık uygun değil. Lütfen başka bir saat seçin.");
            var service = await db.Services.FirstAsync(s => s.Id == r.ServiceId);
            var end = r.StartMinute + service.DurationMinutes;

            var active = db.Appointments.Where(a => a.Status == AppointmentStatus.Pending || a.Status == AppointmentStatus.Confirmed);
            var mine = r.PatientId is int pid
                ? await active.Where(a => a.PatientId == pid && a.Date >= clock.Today).ToListAsync()
                : await active.Where(a => a.PatientPhone == r.PatientPhone && a.Date >= clock.Today).ToListAsync();
            // Sınırlar kişi başınadır: aynı hesaptan iki çocuk aynı saatte farklı hekime gidebilir.
            mine = mine.Where(a => a.PatientName == r.PatientName).ToList();

            if (mine.Any(a => a.Date == r.Date && Scheduling.Overlaps(r.StartMinute, end, a.StartMinute, a.EndMinute)))
                throw new BookingException("Bu saatte zaten bir randevunuz var.");
            var upcoming = mine.Count(a => a.Date > clock.Today || a.EndMinute > clock.MinuteOfDay);
            if (!r.ByStaff && upcoming >= Scheduling.MaxUpcomingPerPatient)
                throw new BookingException($"En fazla {Scheduling.MaxUpcomingPerPatient} gelecek randevunuz olabilir.");

            var doctorId = await LeastBusyAsync(r.Date, slot.DoctorIds);

            var appointment = new Appointment
            {
                DoctorId = doctorId, ServiceId = service.Id, PatientId = r.PatientId,
                PatientName = r.PatientName, PatientPhone = r.PatientPhone, FamilyMemberId = r.FamilyMemberId, Date = r.Date,
                StartMinute = r.StartMinute, EndMinute = end, Note = r.Note, Source = r.Source,
                Status = r.ByStaff ? AppointmentStatus.Confirmed : AppointmentStatus.Pending,
                CreatedAtUtc = clock.UtcNow
            };
            db.Appointments.Add(appointment);
            // Randevu alınan gün için bekleme kaydına gerek kalmaz.
            if (r.PatientId is int patient)
                db.Waitlist.RemoveRange(db.Waitlist.Where(w => w.PatientId == patient && w.PatientName == r.PatientName && w.Date == r.Date));
            await db.SaveChangesAsync();
            await db.Entry(appointment).Reference(a => a.Doctor).LoadAsync();
            return appointment;
        }
        finally
        {
            bookingLock.Gate.Release();
        }
    }

    /// <summary>Hekim seçilmediyse o gün en az dolu olan atanır.</summary>
    private async Task<int> LeastBusyAsync(DateOnly date, List<int> candidates, int ignoreId = 0)
    {
        var load = await db.Appointments
            .Where(a => a.Date == date && a.Status != AppointmentStatus.Cancelled && a.Id != ignoreId)
            .GroupBy(a => a.DoctorId)
            .Select(g => new { g.Key, Minutes = g.Sum(a => a.EndMinute - a.StartMinute) })
            .ToDictionaryAsync(x => x.Key, x => x.Minutes);
        return candidates.OrderBy(id => load.GetValueOrDefault(id)).ThenBy(id => id).First();
    }

    /// <summary>Hasta kendi randevusunu başka saate taşır; klinik yeniden onaylar.</summary>
    public Task<Appointment> RescheduleAsync(int id, int patientId, bool anyDoctor, DateOnly date, int start) =>
        MoveAsync(id, date, start, AppointmentStatus.Pending, a =>
        {
            if (a.PatientId != patientId) throw new BookingException("Randevu bulunamadı.", 404);
            if (!CanPatientCancel(a))
                throw new BookingException("Bu randevu ertelenemez (en geç 2 saat önce). Kliniği arayın.");
            if (a.Date == date && a.StartMinute == start) throw new BookingException("Randevun zaten bu saatte.");
            return anyDoctor ? null : a.DoctorId;
        });

    /// <summary>Klinik, telefonda anlaştığı saate taşır; yeniden onay gerekmez.</summary>
    public Task<Appointment> StaffMoveAsync(int id, int? doctorId, DateOnly date, int start) =>
        MoveAsync(id, date, start, AppointmentStatus.Confirmed, a =>
        {
            if (a.Status is not (AppointmentStatus.Pending or AppointmentStatus.Confirmed))
                throw new BookingException("Yalnızca bekleyen ya da onaylı randevu taşınabilir.");
            if (a.Date == date && a.StartMinute == start && (doctorId is null || doctorId == a.DoctorId))
                throw new BookingException("Randevu zaten bu saatte.");
            return doctorId;
        });

    /// <param name="check">Kuralları denetler ve istenen hekimi (null: fark etmez) döndürür.</param>
    private async Task<Appointment> MoveAsync(int id, DateOnly date, int start, AppointmentStatus status, Func<Appointment, int?> check)
    {
        await bookingLock.Gate.WaitAsync();
        try
        {
            var a = await db.Appointments.FirstOrDefaultAsync(x => x.Id == id)
                    ?? throw new BookingException("Randevu bulunamadı.", 404);
            var wanted = check(a);
            var day = (await GetAvailabilityAsync(a.ServiceId, wanted, date, 1, a.Id))[0];
            var time = Scheduling.Format(start);
            var slot = day.Slots.FirstOrDefault(s => s.Time == time)
                       ?? throw new BookingException("Bu saat artık uygun değil. Lütfen başka bir saat seçin.");
            var service = await db.Services.FirstAsync(s => s.Id == a.ServiceId);
            var end = start + service.DurationMinutes;
            var clash = await db.Appointments.AnyAsync(x => x.Id != a.Id && x.Date == date
                && x.PatientPhone == a.PatientPhone && x.PatientName == a.PatientName
                && (x.Status == AppointmentStatus.Pending || x.Status == AppointmentStatus.Confirmed)
                && x.StartMinute < end && start < x.EndMinute);
            if (clash) throw new BookingException("Bu saatte zaten bir randevu var.");

            a.MovedFrom = $"{a.Date:yyyy-MM-dd} {Scheduling.Format(a.StartMinute)}";
            a.DoctorId = slot.DoctorIds.Contains(a.DoctorId) ? a.DoctorId : await LeastBusyAsync(date, slot.DoctorIds, a.Id);
            (a.Date, a.StartMinute, a.EndMinute, a.Status) = (date, start, end, status);
            a.AttendConfirmedUtc = null; // yeni saat için yeniden sorulur
            await db.SaveChangesAsync();
            await db.Entry(a).Reference(x => x.Doctor).LoadAsync();
            await db.Entry(a).Reference(x => x.Service).LoadAsync();
            return a;
        }
        finally
        {
            bookingLock.Gate.Release();
        }
    }

    public bool CanPatientCancel(Appointment a)
    {
        if (a.Status is not (AppointmentStatus.Pending or AppointmentStatus.Confirmed)) return false;
        var startsAt = a.Date.ToDateTime(TimeOnly.MinValue).AddMinutes(a.StartMinute);
        return startsAt - clock.Now >= TimeSpan.FromMinutes(Scheduling.CancelNoticeMinutes);
    }

    /// <summary>Teyit, onaylı randevuda bir gün önce ve randevu günü sorulur.</summary>
    public bool CanAttend(Appointment a) =>
        a.Status == AppointmentStatus.Confirmed && a.AttendConfirmedUtc is null
        && ((a.Date == clock.Today && a.StartMinute > clock.MinuteOfDay) || a.Date == clock.Today.AddDays(1));

    public async Task SetStatusAsync(int id, AppointmentStatus status)
    {
        await bookingLock.Gate.WaitAsync();
        try
        {
            var a = await db.Appointments.FindAsync(id) ?? throw new BookingException("Randevu bulunamadı.", 404);
            if (a.Status == AppointmentStatus.Cancelled && status != AppointmentStatus.Cancelled)
            {
                var taken = await db.Appointments.AnyAsync(x => x.Id != a.Id && x.DoctorId == a.DoctorId && x.Date == a.Date
                    && x.Status != AppointmentStatus.Cancelled && x.StartMinute < a.EndMinute && a.StartMinute < x.EndMinute);
                if (taken) throw new BookingException("Bu saat başka bir randevuya verilmiş; iptal geri alınamaz.");
            }
            a.Status = status;
            await db.SaveChangesAsync();
        }
        finally
        {
            bookingLock.Gate.Release();
        }
    }
}
