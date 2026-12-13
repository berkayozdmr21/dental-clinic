using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Clinic.Api.Endpoints;

public static class PublicEndpoints
{
    public static IResult Error(string message, int status = 400) => Results.Json(new { error = message }, statusCode: status);

    public static void MapPublic(this IEndpointRouteBuilder api)
    {
        api.MapGet("/clinic", async (ClinicDb db) =>
        {
            var info = await db.Settings.AsNoTracking().SingleAsync();
            var days = await db.WorkingDays.ToListAsync();
            // Pazartesi ilk sırada
            var hours = days.OrderBy(d => ((int)d.Day + 6) % 7).Select(d => d.ToDto()).ToList();
            // Köşeli parantezli adres henüz doldurulmamış örnek metindir.
            var map = info.MapUrl != "" || info.Address == "" || info.Address.StartsWith('[') ? info.MapUrl
                : "https://www.google.com/maps/search/?api=1&query=" + Uri.EscapeDataString(info.Address);
            return new ClinicDto(info.Name, info.Phone, info.Address, map, hours);
        });

        api.MapGet("/privacy", async (ClinicDb db) =>
        {
            var info = await db.Settings.AsNoTracking().SingleAsync();
            return Privacy.For(info.Name, info.Address, info.Phone);
        });

        api.MapGet("/doctors", async (ClinicDb db) =>
            (await db.Doctors.Where(d => d.Active).OrderBy(d => d.Id).ToListAsync()).Select(d => d.ToDto()));

        api.MapGet("/services", async (ClinicDb db) =>
            (await db.Services.Where(s => s.Active).OrderBy(s => s.Id).ToListAsync()).Select(s => s.ToDto()));

        api.MapGet("/availability", async (int serviceId, DateOnly date, int? doctorId, BookingService booking) =>
            (await booking.GetAvailabilityAsync(serviceId, doctorId, date, 1))[0]);

        api.MapGet("/availability/days", async (int serviceId, int? doctorId, DateOnly? from, int? days, BookingService booking, ClinicClock clock) =>
        {
            var list = await booking.GetAvailabilityAsync(serviceId, doctorId, from ?? clock.Today, Math.Clamp(days ?? 14, 1, 62));
            return list.Select(d => new { d.Date, d.IsClosed, FreeCount = d.Slots.Count });
        });

        var auth = api.MapGroup("/auth").RequireRateLimiting("auth");

        auth.MapPost("/register", async (RegisterInput input, ClinicDb db, TokenService tokens, ClinicClock clock) =>
        {
            var name = input.FullName?.Trim() ?? "";
            var phone = Phone.Normalize(input.Phone);
            if (name.Length is < 3 or > 80) return Error("Ad soyad 3–80 karakter olmalı.");
            if (phone is null) return Error("Geçerli bir cep telefonu yazın (5XX XXX XX XX).");
            if (input.Password is null || input.Password.Length is < 8 or > 100) return Error("Şifre en az 8 karakter olmalı.");
            if (!input.Consent) return Error("Devam etmek için KVKK metnini onaylayın.");
            if (await db.Users.AnyAsync(u => u.Phone == phone)) return Error("Bu telefonla kayıt var. Giriş yapın.", 409);

            var user = new User { FullName = name, Phone = phone, ConsentAtUtc = clock.UtcNow };
            user.PasswordHash = new PasswordHasher<User>().HashPassword(user, input.Password);
            db.Users.Add(user);
            await db.SaveChangesAsync();
            return Results.Ok(new AuthDto(tokens.Create(user), user.ToDto()));
        });

        auth.MapPost("/reset", async (ResetInput input, ClinicDb db, TokenService tokens, ClinicClock clock) =>
        {
            if (input.Password is null || input.Password.Length is < 8 or > 100) return Error("Yeni şifre en az 8 karakter olmalı.");
            var phone = Phone.Normalize(input.Phone);
            var user = await db.Users.FirstOrDefaultAsync(u => u.Phone == phone && u.Role == Roles.Patient);
            var ok = user is not null && PasswordReset.TryUse(user, input.Code?.Trim() ?? "", input.Password, clock.UtcNow);
            await db.SaveChangesAsync();
            return ok ? Results.Ok(new AuthDto(tokens.Create(user!), user!.ToDto()))
                : Error("Kod hatalı ya da süresi dolmuş. Klinikten yeni kod isteyin.");
        });

        auth.MapPost("/login", async (LoginInput input, ClinicDb db, TokenService tokens) =>
        {
            var phone = Phone.Normalize(input.Phone);
            var user = await db.Users.FirstOrDefaultAsync(u => u.Phone == phone);
            var ok = user is not null && new PasswordHasher<User>()
                .VerifyHashedPassword(user, user.PasswordHash, input.Password ?? "") != PasswordVerificationResult.Failed;
            return ok ? Results.Ok(new AuthDto(tokens.Create(user!), user!.ToDto())) : Error("Telefon veya şifre hatalı.", 401);
        });
    }
}
