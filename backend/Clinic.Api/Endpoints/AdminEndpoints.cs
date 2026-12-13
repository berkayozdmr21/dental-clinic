using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using static Clinic.Api.Endpoints.PublicEndpoints;

namespace Clinic.Api.Endpoints;

public static class AdminEndpoints
{
    public static void MapAdmin(this IEndpointRouteBuilder api)
    {
        var admin = api.MapGroup("/admin").RequireAuthorization(p => p.RequireRole(Roles.Staff));

        // Hekim hesabının da kullandığı uçlar; hekim yalnızca kendi kayıtlarını görür.
        var panel = api.MapGroup("/admin").RequireAuthorization(p => p.RequireRole(Roles.Staff, Roles.Doctor));
        panel.AddEndpointFilter(async (context, next) =>
        {
            var http = context.HttpContext;
            if (http.User.IsInRole(Roles.Doctor))
            {
                var db = http.RequestServices.GetRequiredService<ClinicDb>();
                var id = http.User.Id();
                var doctorId = await db.Users.Where(u => u.Id == id && u.Role == Roles.Doctor).Select(u => u.DoctorId).FirstOrDefaultAsync();
                // Hesap kaldırıldıysa eldeki oturum da geçersizdir.
                if (doctorId is null) return Results.Unauthorized();
                http.Items[ScopeKey] = doctorId.Value;
            }
            return await next(context);
        });

        panel.MapGet("/appointments", async (DateOnly date, HttpContext http, ClinicDb db) =>
        {
            var only = Scope(http);
            var list = await db.Appointments.Include(a => a.Doctor).Include(a => a.Service)
                .Where(a => a.Date == date && (only == null || a.DoctorId == only)).OrderBy(a => a.StartMinute).ToListAsync();
            return list.Select(a => a.ToDto(false));
        });

        // Bugünden itibaren tüm günlerdeki onay bekleyen istekler, en yakın tarih üstte.
        panel.MapGet("/appointments/pending", async (HttpContext http, ClinicDb db, ClinicClock clock) =>
        {
            var today = clock.Today;
            var only = Scope(http);
            var list = await db.Appointments.Include(a => a.Doctor).Include(a => a.Service)
                .Where(a => a.Status == AppointmentStatus.Pending && a.Date >= today && (only == null || a.DoctorId == only))
                .OrderBy(a => a.Date).ThenBy(a => a.StartMinute).ToListAsync();
            return list.Select(a => a.ToDto(false));
        });

        admin.MapPost("/appointments", async (StaffAppointmentInput input, ClinicDb db, BookingService booking, ClinicEvents events) =>
        {
            if (!Scheduling.TryParse(input.Time, out var start)) return Error("Saat seçin.");
            var name = input.PatientName?.Trim() ?? "";
            var phone = Phone.Normalize(input.PatientPhone);
            if (name.Length is < 3 or > 80) return Error("Hasta adı 3–80 karakter olmalı.");
            if (phone is null) return Error("Geçerli bir cep telefonu yazın.");
            var note = input.Note?.Trim() ?? "";
            if (note.Length > 300) return Error("Not en fazla 300 karakter olabilir.");
            var patient = await db.Users.FirstOrDefaultAsync(u => u.Phone == phone && u.Role == Roles.Patient);

            var created = await booking.BookAsync(new BookingRequest(
                input.ServiceId, input.DoctorId, input.Date, start, patient?.Id, name, phone, note, "panel", ByStaff: true));
            await db.Entry(created).Reference(a => a.Service).LoadAsync();
            events.Publish();
            return Results.Ok(created.ToDto(false));
        });

        panel.MapPatch("/appointments/{id:int}/status", async (int id, StatusInput input, HttpContext http, ClinicDb db,
            BookingService booking, ClinicEvents events) =>
        {
            if (!Enum.IsDefined(input.Status)) return Error("Geçersiz durum.");
            if (Scope(http) is int only && !await db.Appointments.AnyAsync(a => a.Id == id && a.DoctorId == only))
                return Error("Randevu bulunamadı.", 404);
            await booking.SetStatusAsync(id, input.Status);
            events.Publish();
            return Results.NoContent();
        });

        panel.MapGet("/doctors", async (HttpContext http, ClinicDb db) =>
        {
            var only = Scope(http);
            return (await db.Doctors.Where(d => only == null || d.Id == only).OrderBy(d => d.Id).ToListAsync()).Select(d => d.ToDto());
        });
        admin.MapPost("/doctors", (DoctorInput input, ClinicDb db, ClinicEvents events) => SaveDoctor(new Doctor(), input, db, events));
        admin.MapPut("/doctors/{id:int}", async (int id, DoctorInput input, ClinicDb db, ClinicEvents events) =>
            await db.Doctors.FindAsync(id) is { } doctor ? await SaveDoctor(doctor, input, db, events) : Error("Hekim bulunamadı.", 404));

        // Tedavi planı: hekim yalnızca kendisine gelen hastanınkini görür ve düzenler.
        static async Task<bool> MayTreat(HttpContext http, ClinicDb db, string phone, string name) =>
            Scope(http) is not int only
            || await db.Appointments.AnyAsync(a => a.PatientPhone == phone && a.PatientName == name && a.DoctorId == only);

        panel.MapGet("/plans", async (string phone, string? name, HttpContext http, ClinicDb db) =>
        {
            var list = await db.Plans.AsNoTracking()
                .Where(x => x.PatientPhone == phone && (name == null || x.PatientName == name))
                .OrderByDescending(x => x.Id).ToListAsync();
            var allowed = new List<TreatmentPlan>();
            foreach (var plan in list)
                if (await MayTreat(http, db, plan.PatientPhone, plan.PatientName)) allowed.Add(plan);
            return allowed;
        });

        panel.MapPost("/plans", async (PlanInput input, HttpContext http, ClinicDb db, ClinicEvents events) =>
        {
            var (phone, name, title) = (input.Phone ?? "", input.Name?.Trim() ?? "", input.Title?.Trim() ?? "");
            var steps = (input.Steps ?? []).Select(s => s.Trim()).Where(s => s != "").ToList();
            if (title.Length is < 2 or > 100) return Error("Plan adı 2–100 karakter olmalı.");
            if (steps.Count is < 1 or > 12 || steps.Any(s => s.Length > 120)) return Error("1–12 adım yazın (her biri en çok 120 karakter).");
            var visit = await db.Appointments.AsNoTracking().OrderByDescending(a => a.Id)
                .FirstOrDefaultAsync(a => a.PatientPhone == phone && a.PatientName == name);
            if (visit is null || !await MayTreat(http, db, phone, name)) return Error("Hasta bulunamadı.", 404);
            var account = await db.Users.FirstOrDefaultAsync(u => u.Phone == phone && u.Role == Roles.Patient);
            db.Plans.Add(new TreatmentPlan
            {
                PatientId = account?.Id, PatientPhone = phone, PatientName = name, Title = title,
                Steps = steps.Select(s => new PlanStep(s, null)).ToList()
            });
            await db.SaveChangesAsync();
            events.Publish();
            return Results.NoContent();
        });

        panel.MapPatch("/plans/{id:int}/steps/{index:int}", async (int id, int index, StepInput input, HttpContext http,
            ClinicDb db, ClinicClock clock, ClinicEvents events) =>
        {
            var plan = await db.Plans.FindAsync(id);
            if (plan is null || index < 0 || index >= plan.Steps.Count || !await MayTreat(http, db, plan.PatientPhone, plan.PatientName))
                return Error("Adım bulunamadı.", 404);
            var steps = plan.Steps.ToList();
            steps[index] = steps[index] with { DoneOn = input.Done ? clock.Today : null };
            plan.Steps = steps;
            await db.SaveChangesAsync();
            events.Publish();
            return Results.NoContent();
        });

        panel.MapDelete("/plans/{id:int}", async (int id, HttpContext http, ClinicDb db, ClinicEvents events) =>
        {
            var plan = await db.Plans.FindAsync(id);
            if (plan is null || !await MayTreat(http, db, plan.PatientPhone, plan.PatientName)) return Error("Plan bulunamadı.", 404);
            db.Plans.Remove(plan);
            await db.SaveChangesAsync();
            events.Publish();
            return Results.NoContent();
        });

        // Telefonla arayan hastanın randevusunu taşıma
        admin.MapGet("/appointments/{id:int}/days", async (int id, int? doctorId, ClinicDb db, BookingService booking, ClinicClock clock) =>
        {
            var a = await db.Appointments.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id);
            if (a is null) return Error("Randevu bulunamadı.", 404);
            var list = await booking.GetAvailabilityAsync(a.ServiceId, doctorId, clock.Today, 61, a.Id);
            return Results.Ok(list.Select(d => new { d.Date, d.IsClosed, FreeCount = d.Slots.Count }));
        });

        admin.MapGet("/appointments/{id:int}/slots", async (int id, DateOnly date, int? doctorId, ClinicDb db, BookingService booking) =>
        {
            var a = await db.Appointments.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id);
            if (a is null) return Error("Randevu bulunamadı.", 404);
            return Results.Ok((await booking.GetAvailabilityAsync(a.ServiceId, doctorId, date, 1, a.Id))[0]);
        });

        admin.MapPost("/appointments/{id:int}/move", async (int id, MoveInput input, BookingService booking, ClinicEvents events) =>
        {
            if (!Scheduling.TryParse(input.Time, out var start)) return Error("Saat seçin.");
            var moved = await booking.StaffMoveAsync(id, input.DoctorId, input.Date, start);
            events.Publish();
            return Results.Ok(moved.ToDto(false));
        });

        // Hekim giriş hesapları
        admin.MapGet("/doctors/{id:int}/account", async (int id, ClinicDb db) =>
            new { phone = await db.Users.Where(u => u.Role == Roles.Doctor && u.DoctorId == id).Select(u => u.Phone).FirstOrDefaultAsync() });

        admin.MapPut("/doctors/{id:int}/account", async (int id, DoctorAccountInput input, ClinicDb db) =>
        {
            var doctor = await db.Doctors.FindAsync(id);
            if (doctor is null) return Error("Hekim bulunamadı.", 404);
            var phone = Phone.Normalize(input.Phone);
            if (phone is null) return Error("Geçerli bir cep telefonu yazın.");
            if (input.Password is null || input.Password.Length is < 8 or > 100) return Error("Şifre en az 8 karakter olmalı.");

            var user = await db.Users.FirstOrDefaultAsync(u => u.Role == Roles.Doctor && u.DoctorId == id);
            if (await db.Users.AnyAsync(u => u.Phone == phone && (user == null || u.Id != user.Id)))
                return Error("Bu telefon başka bir hesapta kayıtlı.", 409);
            if (user is null) db.Users.Add(user = new User { Role = Roles.Doctor, DoctorId = id });
            (user.FullName, user.Phone) = (doctor.Name, phone);
            user.PasswordHash = new PasswordHasher<User>().HashPassword(user, input.Password);
            await db.SaveChangesAsync();
            return Results.NoContent();
        });

        admin.MapDelete("/doctors/{id:int}/account", async (int id, ClinicDb db) =>
        {
            await db.Users.Where(u => u.Role == Roles.Doctor && u.DoctorId == id).ExecuteDeleteAsync();
            return Results.NoContent();
        });

        admin.MapGet("/services", async (ClinicDb db) =>
            (await db.Services.OrderBy(s => s.Id).ToListAsync()).Select(s => s.ToDto()));
        admin.MapPost("/services", (ServiceInput input, ClinicDb db, ClinicEvents events) => SaveService(new Service(), input, db, events));
        admin.MapPut("/services/{id:int}", async (int id, ServiceInput input, ClinicDb db, ClinicEvents events) =>
            await db.Services.FindAsync(id) is { } service ? await SaveService(service, input, db, events) : Error("Tedavi bulunamadı.", 404));

        admin.MapPut("/hours", async (List<HoursDto> input, ClinicDb db, ClinicEvents events) =>
        {
            var days = await db.WorkingDays.ToDictionaryAsync(d => d.Day);
            foreach (var h in input)
            {
                if (!days.TryGetValue(h.Day, out var day)) return Error("Geçersiz gün.");
                day.IsClosed = h.IsClosed;
                if (h.IsClosed) continue;
                if (!Scheduling.TryParse(h.Open, out var open) || !Scheduling.TryParse(h.Close, out var close) || open >= close)
                    return Error("Açılış saati kapanıştan önce olmalı.");
                int? breakStart = null, breakEnd = null;
                if (!string.IsNullOrEmpty(h.BreakStart) || !string.IsNullOrEmpty(h.BreakEnd))
                {
                    if (!Scheduling.TryParse(h.BreakStart, out var bs) || !Scheduling.TryParse(h.BreakEnd, out var be)
                        || bs >= be || bs < open || be > close)
                        return Error("Mola çalışma saatlerinin içinde olmalı.");
                    (breakStart, breakEnd) = (bs, be);
                }
                (day.OpenMinute, day.CloseMinute, day.BreakStartMinute, day.BreakEndMinute) = (open, close, breakStart, breakEnd);
            }
            await db.SaveChangesAsync();
            events.Publish();
            return Results.NoContent();
        });

        panel.MapGet("/time-off", async (HttpContext http, ClinicDb db, ClinicClock clock) =>
        {
            var today = clock.Today;
            var only = Scope(http);
            var list = await db.TimeOffs.Include(t => t.Doctor)
                .Where(t => t.Date >= today && (only == null || t.DoctorId == null || t.DoctorId == only))
                .OrderBy(t => t.Date).ThenBy(t => t.StartMinute).ToListAsync();
            return list.Select(t => new TimeOffDto(t.Id, t.DoctorId, t.Doctor?.Name ?? "Tüm klinik", t.Date,
                Scheduling.Format(t.StartMinute), Scheduling.Format(t.EndMinute), t.Reason));
        });

        admin.MapPost("/time-off", async (TimeOffInput input, ClinicDb db, ClinicClock clock, ClinicEvents events) =>
        {
            if (!Scheduling.TryParse(input.Start, out var start) || !Scheduling.TryParse(input.End, out var end) || start >= end)
                return Error("Başlangıç saati bitişten önce olmalı.");
            if (input.Date < clock.Today) return Error("Geçmiş güne izin eklenemez.");
            if (input.DoctorId is int id && !await db.Doctors.AnyAsync(d => d.Id == id)) return Error("Hekim bulunamadı.", 404);
            db.TimeOffs.Add(new TimeOff { DoctorId = input.DoctorId, Date = input.Date, StartMinute = start, EndMinute = end, Reason = input.Reason?.Trim() ?? "" });
            await db.SaveChangesAsync();
            // Mevcut randevular silinmez; klinik kaç hastayı araması gerektiğini görsün.
            var affected = await db.Appointments.CountAsync(a => a.Date == input.Date
                && (input.DoctorId == null || a.DoctorId == input.DoctorId)
                && (a.Status == AppointmentStatus.Pending || a.Status == AppointmentStatus.Confirmed)
                && a.StartMinute < end && start < a.EndMinute);
            events.Publish();
            return Results.Ok(new { affected });
        });

        admin.MapDelete("/time-off/{id:int}", async (int id, ClinicDb db, ClinicEvents events) =>
        {
            var removed = await db.TimeOffs.Where(t => t.Id == id).ExecuteDeleteAsync();
            if (removed == 0) return Error("Kayıt bulunamadı.", 404);
            events.Publish();
            return Results.NoContent();
        });
    }

    private const string ScopeKey = "doctor-scope";

    /// <summary>Hekim hesabıysa kendi hekim numarası, klinik yönetimiyse null (her şey).</summary>
    private static int? Scope(HttpContext http) => http.Items[ScopeKey] as int?;

    private static async Task<IResult> SaveDoctor(Doctor doctor, DoctorInput input, ClinicDb db, ClinicEvents events)
    {
        if (string.IsNullOrWhiteSpace(input.Name) || string.IsNullOrWhiteSpace(input.Specialty)) return Error("Ad ve uzmanlık gerekli.");
        (doctor.Name, doctor.Specialty, doctor.Bio, doctor.Active) =
            (input.Name.Trim(), input.Specialty.Trim(), input.Bio?.Trim() ?? "", input.Active);
        if (input.Color is { Length: 7 } c && c[0] == '#' && c[1..].All(char.IsAsciiHexDigit)) doctor.Color = c;
        if (doctor.Id == 0) db.Doctors.Add(doctor);
        await db.SaveChangesAsync();
        events.Publish();
        return Results.Ok(doctor.ToDto());
    }

    private static async Task<IResult> SaveService(Service service, ServiceInput input, ClinicDb db, ClinicEvents events)
    {
        if (string.IsNullOrWhiteSpace(input.Name)) return Error("Tedavi adı gerekli.");
        if (input.DurationMinutes is < 30 or > 240 || input.DurationMinutes % 30 != 0)
            return Error("Süre 30 dakikanın katı olmalı (30–240).");
        var tips = input.CareTips?.Trim().ReplaceLineEndings("\n") ?? "";
        if (tips.Length > 1000) return Error("Bakım önerileri en fazla 1000 karakter olabilir.");
        service.CareTips = tips;
        (service.Name, service.Description, service.DurationMinutes, service.Active) =
            (input.Name.Trim(), input.Description?.Trim() ?? "", input.DurationMinutes, input.Active);
        if (service.Id == 0) db.Services.Add(service);
        await db.SaveChangesAsync();
        events.Publish();
        return Results.Ok(service.ToDto());
    }
}
