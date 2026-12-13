using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using static Clinic.Api.Endpoints.PublicEndpoints;

namespace Clinic.Api.Endpoints;

public static class WaitlistEndpoints
{
    private const int MaxPerPatient = 5;

    public static void MapWaitlist(this IEndpointRouteBuilder api)
    {
        var mine = api.MapGroup("/waitlist").RequireAuthorization();

        mine.MapGet("/", async (ClaimsPrincipal principal, ClinicDb db, BookingService booking, ClinicClock clock) =>
        {
            var userId = principal.Id();
            return await Describe(db.Waitlist.Where(w => w.PatientId == userId), db, booking, clock);
        });

        mine.MapPost("/", async (WaitlistInput input, ClaimsPrincipal principal, ClinicDb db, BookingService booking,
            ClinicClock clock, ClinicEvents events) =>
        {
            var user = await db.Users.FindAsync(principal.Id());
            if (user is null) return Error("Oturum geçersiz.", 401);
            if (input.Date < clock.Today || input.Date > clock.Today.AddDays(Scheduling.MaxDaysAhead))
                return Error("Bu gün için kayıt alınamıyor.");
            if (input.DoctorId is int d && !await db.Doctors.AnyAsync(x => x.Id == d && x.Active)) return Error("Hekim bulunamadı.", 404);
            FamilyMember? member = null;
            if (input.FamilyMemberId is int memberId)
            {
                member = await db.FamilyMembers.FirstOrDefaultAsync(m => m.Id == memberId && m.UserId == user.Id);
                if (member is null) return Error("Aile üyesi bulunamadı.", 404);
            }
            var day = (await booking.GetAvailabilityAsync(input.ServiceId, input.DoctorId, input.Date, 1))[0];
            if (day.IsClosed) return Error("Klinik bu gün kapalı.");
            if (day.Slots.Count > 0) return Error("Bu günde boş saat var; hemen randevu alabilirsin.", 409);

            var name = member?.FullName ?? user.FullName;
            var existing = await db.Waitlist.Where(w => w.PatientId == user.Id && w.Date >= clock.Today).ToListAsync();
            if (existing.Any(w => w.Date == input.Date && w.ServiceId == input.ServiceId && w.PatientName == name))
                return Error("Bu gün için zaten listedesin.", 409);
            if (existing.Count >= MaxPerPatient) return Error($"En fazla {MaxPerPatient} bekleme kaydın olabilir.");

            db.Waitlist.Add(new WaitlistEntry
            {
                PatientId = user.Id, PatientName = name, FamilyMemberId = member?.Id,
                ServiceId = input.ServiceId, DoctorId = input.DoctorId, Date = input.Date
            });
            await db.SaveChangesAsync();
            events.Publish();
            return Results.NoContent();
        });

        mine.MapDelete("/{id:int}", async (int id, ClaimsPrincipal principal, ClinicDb db, ClinicEvents events) =>
        {
            var userId = principal.Id();
            await db.Waitlist.Where(w => w.Id == id && w.PatientId == userId).ExecuteDeleteAsync();
            events.Publish();
            return Results.NoContent();
        });

        api.MapGet("/admin/waitlist", async (ClinicDb db, BookingService booking, ClinicClock clock) =>
                await Describe(db.Waitlist, db, booking, clock))
            .RequireAuthorization(p => p.RequireRole(Roles.Staff));
    }

    /// <summary>Geçmemiş kayıtlar, o gün için şu an kaç saat açıldığıyla birlikte.</summary>
    private static async Task<List<WaitlistDto>> Describe(IQueryable<WaitlistEntry> query, ClinicDb db, BookingService booking, ClinicClock clock)
    {
        var today = clock.Today;
        var entries = await query.AsNoTracking().Include(w => w.Service)
            .Where(w => w.Date >= today).OrderBy(w => w.Date).ThenBy(w => w.Id).ToListAsync();
        var doctors = await db.Doctors.ToDictionaryAsync(d => d.Id, d => d.Name);
        var phones = await db.Users.ToDictionaryAsync(u => u.Id, u => u.Phone);
        var result = new List<WaitlistDto>();
        foreach (var w in entries)
        {
            // Yayından kaldırılan tedavi için saat açılmaz.
            var free = w.Service.Active
                ? (await booking.GetAvailabilityAsync(w.ServiceId, w.DoctorId, w.Date, 1))[0].Slots.Count
                : 0;
            result.Add(new WaitlistDto(w.Id, w.Date, w.ServiceId, w.Service.Name, w.DoctorId,
                w.DoctorId is int d ? doctors.GetValueOrDefault(d, "") : "Fark etmez",
                w.FamilyMemberId, w.PatientName, phones.GetValueOrDefault(w.PatientId, ""), free));
        }
        return result;
    }
}
