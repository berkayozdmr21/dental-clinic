namespace Clinic.Api;

public record DoctorLoad(int DoctorId, string Name, int BookedMinutes, int OpenMinutes);
public record ServiceCount(string Name, int Count);
public record WeekSummary(DateOnly From, DateOnly To, int Total, int Pending, int NoShows, int Cancelled,
    List<DoctorLoad> Doctors, List<ServiceCount> Services);

/// <summary>Pazartesi–pazar haftasının doluluk, gelmeyen ve tedavi sayıları.</summary>
public static class Summary
{
    public static DateOnly MondayOf(DateOnly date) => date.AddDays(-(((int)date.DayOfWeek + 6) % 7));

    /// <param name="appointments">O haftanın randevuları (Service yüklü).</param>
    public static WeekSummary Build(DateOnly monday, IReadOnlyDictionary<DayOfWeek, WorkingDay> week,
        IReadOnlyList<Doctor> doctors, IReadOnlyList<TimeOff> offs, IReadOnlyList<Appointment> appointments)
    {
        // İptaller takvimde yer tutmaz; gelmeyen hastanın saati ise kullanılamamıştır, dolu sayılır.
        var live = appointments.Where(a => a.Status != AppointmentStatus.Cancelled).ToList();
        var loads = doctors
            .Where(d => d.Active || live.Any(a => a.DoctorId == d.Id))
            .Select(d => new DoctorLoad(d.Id, d.Name,
                live.Where(a => a.DoctorId == d.Id).Sum(a => a.EndMinute - a.StartMinute),
                Enumerable.Range(0, 7).Sum(i => OpenMinutes(monday.AddDays(i), d.Id, week, offs))))
            .ToList();
        var services = live.GroupBy(a => a.Service.Name)
            .Select(g => new ServiceCount(g.Key, g.Count()))
            .OrderByDescending(s => s.Count).ThenBy(s => s.Name).ToList();
        return new WeekSummary(monday, monday.AddDays(6), live.Count,
            live.Count(a => a.Status == AppointmentStatus.Pending),
            live.Count(a => a.Status == AppointmentStatus.NoShow),
            appointments.Count - live.Count, loads, services);
    }

    private static int OpenMinutes(DateOnly date, int doctorId, IReadOnlyDictionary<DayOfWeek, WorkingDay> week, IReadOnlyList<TimeOff> offs)
    {
        var day = week[date.DayOfWeek];
        if (day.IsClosed) return 0;
        var blocked = offs.Where(o => o.Date == date && (o.DoctorId == null || o.DoctorId == doctorId)).ToList();
        return Enumerable.Range(day.OpenMinute, day.CloseMinute - day.OpenMinute).Count(m =>
            !(m >= day.BreakStartMinute && m < day.BreakEndMinute) && !blocked.Any(o => m >= o.StartMinute && m < o.EndMinute));
    }
}
