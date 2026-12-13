using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using static Clinic.Api.Endpoints.PublicEndpoints;

namespace Clinic.Api.Endpoints;

public static class PatientEndpoints
{
    public static void MapPatient(this IEndpointRouteBuilder api)
    {
        var family = api.MapGroup("/family").RequireAuthorization();
        family.MapGet("/", async (ClaimsPrincipal principal, ClinicDb db) =>
        {
            var userId = principal.Id();
            return await db.FamilyMembers.Where(m => m.UserId == userId).OrderBy(m => m.Id)
                .Select(m => new FamilyDto(m.Id, m.FullName)).ToListAsync();
        });
        family.MapPost("/", async (FamilyInput input, ClaimsPrincipal principal, ClinicDb db) =>
        {
            var userId = principal.Id();
            var user = await db.Users.FindAsync(userId);
            if (user is null) return Error("Oturum geçersiz.", 401);
            var name = input.FullName?.Trim() ?? "";
            if (name.Length is < 3 or > 80) return Error("Ad soyad 3–80 karakter olmalı.");
            var names = await db.FamilyMembers.Where(m => m.UserId == userId).Select(m => m.FullName).ToListAsync();
            if (names.Count >= 6) return Error("En fazla 6 aile üyesi ekleyebilirsin.");
            // Randevular kişiyi adıyla ayırır; aynı ad iki kez olamaz.
            if (names.Append(user.FullName).Contains(name, StringComparer.OrdinalIgnoreCase)) return Error("Bu isim zaten kayıtlı.", 409);
            var member = new FamilyMember { UserId = userId, FullName = name };
            db.FamilyMembers.Add(member);
            await db.SaveChangesAsync();
            return Results.Ok(new FamilyDto(member.Id, member.FullName));
        });
        // Silinen kişinin eski randevuları adıyla birlikte kalır.
        family.MapDelete("/{id:int}", async (int id, ClaimsPrincipal principal, ClinicDb db) =>
        {
            var userId = principal.Id();
            await db.FamilyMembers.Where(m => m.Id == id && m.UserId == userId).ExecuteDeleteAsync();
            return Results.NoContent();
        });

        api.MapGet("/plans", async (ClaimsPrincipal principal, ClinicDb db) =>
        {
            var userId = principal.Id();
            return await db.Plans.AsNoTracking().Where(p => p.PatientId == userId).OrderByDescending(p => p.Id).ToListAsync();
        }).RequireAuthorization();

        var group = api.MapGroup("/appointments").RequireAuthorization();

        group.MapGet("/mine", async (ClaimsPrincipal principal, ClinicDb db, BookingService booking) =>
        {
            var id = principal.Id();
            var list = await db.Appointments.Include(a => a.Doctor).Include(a => a.Service)
                .Where(a => a.PatientId == id)
                .OrderByDescending(a => a.Date).ThenByDescending(a => a.StartMinute).ToListAsync();
            return list.Select(a => a.ToDto(booking.CanPatientCancel(a), booking.CanAttend(a)));
        });

        group.MapPost("/", async (CreateAppointmentInput input, ClaimsPrincipal principal, ClinicDb db,
            BookingService booking, ClinicEvents events) =>
        {
            if (!Scheduling.TryParse(input.Time, out var start)) return Error("Saat seçin.");
            var note = input.Note?.Trim() ?? "";
            if (note.Length > 300) return Error("Not en fazla 300 karakter olabilir.");
            var user = await db.Users.FindAsync(principal.Id());
            if (user is null) return Error("Oturum geçersiz.", 401);

            FamilyMember? member = null;
            if (input.FamilyMemberId is int memberId)
            {
                member = await db.FamilyMembers.FirstOrDefaultAsync(m => m.Id == memberId && m.UserId == user.Id);
                if (member is null) return Error("Aile üyesi bulunamadı.", 404);
            }

            var created = await booking.BookAsync(new BookingRequest(
                input.ServiceId, input.DoctorId, input.Date, start, user.Id, member?.FullName ?? user.FullName, user.Phone,
                note, input.Source == "mobile" ? "mobile" : "web", ByStaff: false, member?.Id));
            await db.Entry(created).Reference(a => a.Service).LoadAsync();
            events.Publish();
            return Results.Ok(created.ToDto(booking.CanPatientCancel(created)));
        });

        // Erteleme ekranı: randevunun kendi saati boş sayılır.
        group.MapGet("/{id:int}/days", async (int id, bool anyDoctor, ClaimsPrincipal principal, ClinicDb db,
            BookingService booking, ClinicClock clock) =>
        {
            var userId = principal.Id();
            var a = await db.Appointments.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id && x.PatientId == userId);
            if (a is null) return Error("Randevu bulunamadı.", 404);
            var list = await booking.GetAvailabilityAsync(a.ServiceId, anyDoctor ? null : a.DoctorId, clock.Today, 30, a.Id);
            return Results.Ok(list.Select(d => new { d.Date, d.IsClosed, FreeCount = d.Slots.Count }));
        });

        group.MapGet("/{id:int}/slots", async (int id, DateOnly date, bool anyDoctor, ClaimsPrincipal principal,
            ClinicDb db, BookingService booking) =>
        {
            var userId = principal.Id();
            var a = await db.Appointments.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id && x.PatientId == userId);
            if (a is null) return Error("Randevu bulunamadı.", 404);
            var day = (await booking.GetAvailabilityAsync(a.ServiceId, anyDoctor ? null : a.DoctorId, date, 1, a.Id))[0];
            // Şu anki saati tekrar seçtirmenin anlamı yok.
            if (date == a.Date) day.Slots.RemoveAll(s => s.Time == Scheduling.Format(a.StartMinute));
            return Results.Ok(day);
        });

        group.MapPost("/{id:int}/reschedule", async (int id, RescheduleInput input, ClaimsPrincipal principal,
            BookingService booking, ClinicEvents events) =>
        {
            if (!Scheduling.TryParse(input.Time, out var start)) return Error("Saat seçin.");
            var moved = await booking.RescheduleAsync(id, principal.Id(), input.AnyDoctor, input.Date, start);
            events.Publish();
            return Results.Ok(moved.ToDto(booking.CanPatientCancel(moved)));
        });

        group.MapPost("/{id:int}/attend", async (int id, ClaimsPrincipal principal, ClinicDb db,
            BookingService booking, ClinicClock clock, ClinicEvents events) =>
        {
            var userId = principal.Id();
            var a = await db.Appointments.FirstOrDefaultAsync(x => x.Id == id && x.PatientId == userId);
            if (a is null) return Error("Randevu bulunamadı.", 404);
            if (!booking.CanAttend(a)) return Error("Bu randevu için şu an teyit alınmıyor.", 409);
            a.AttendConfirmedUtc = clock.UtcNow;
            await db.SaveChangesAsync();
            events.Publish();
            return Results.NoContent();
        });

        group.MapPost("/{id:int}/cancel", async (int id, ClaimsPrincipal principal, ClinicDb db,
            BookingService booking, ClinicEvents events) =>
        {
            var userId = principal.Id();
            var appointment = await db.Appointments.FirstOrDefaultAsync(a => a.Id == id && a.PatientId == userId);
            if (appointment is null) return Error("Randevu bulunamadı.", 404);
            if (!booking.CanPatientCancel(appointment))
                return Error("Bu randevu iptal edilemez (en geç 2 saat önce). Kliniği arayın.", 409);
            await booking.SetStatusAsync(id, AppointmentStatus.Cancelled);
            events.Publish();
            return Results.NoContent();
        });
    }
}
