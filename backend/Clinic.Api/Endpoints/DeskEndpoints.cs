using System.Globalization;
using Microsoft.EntityFrameworkCore;
using static Clinic.Api.Endpoints.PublicEndpoints;

namespace Clinic.Api.Endpoints;

/// <summary>Yalnızca klinik yönetiminin gördüğü ekranlar: hasta kartı.</summary>
public static class DeskEndpoints
{
    private static readonly CompareInfo Turkish = CultureInfo.GetCultureInfo("tr-TR").CompareInfo;

    public static void MapDesk(this IEndpointRouteBuilder api)
    {
        var desk = api.MapGroup("/admin").RequireAuthorization(p => p.RequireRole(Roles.Staff));

        desk.MapGet("/summary", async (DateOnly? date, ClinicDb db, ClinicClock clock) =>
        {
            var monday = Summary.MondayOf(date ?? clock.Today);
            var sunday = monday.AddDays(6);
            return Summary.Build(monday,
                await db.WorkingDays.ToDictionaryAsync(d => d.Day),
                await db.Doctors.AsNoTracking().OrderBy(d => d.Id).ToListAsync(),
                await db.TimeOffs.AsNoTracking().Where(t => t.Date >= monday && t.Date <= sunday).ToListAsync(),
                await db.Appointments.AsNoTracking().Include(a => a.Service).Where(a => a.Date >= monday && a.Date <= sunday).ToListAsync());
        });

        desk.MapGet("/recall", async (ClinicDb db, ClinicClock clock) =>
            Recall.Due(clock.Today,
                await db.Appointments.AsNoTracking().Include(a => a.Service).ToListAsync(),
                await db.PatientRecords.AsNoTracking().ToDictionaryAsync(r => r.Phone, r => r.RecallCalledOn)));

        desk.MapPost("/recall/{phone}/called", async (string phone, ClinicDb db, ClinicClock clock, ClinicEvents events) =>
        {
            if (!await db.Appointments.AnyAsync(a => a.PatientPhone == phone)) return Error("Hasta bulunamadı.", 404);
            var record = await db.PatientRecords.FindAsync(phone);
            if (record is null) db.PatientRecords.Add(record = new PatientRecord { Phone = phone });
            record.RecallCalledOn = clock.Today;
            await db.SaveChangesAsync();
            events.Publish();
            return Results.NoContent();
        });

        desk.MapGet("/clinic", async (ClinicDb db) =>
        {
            var c = await db.Settings.AsNoTracking().SingleAsync();
            return new ClinicInput(c.Name, c.Phone, c.Address, c.MapUrl);
        });

        desk.MapPut("/clinic", async (ClinicInput input, ClinicDb db, ClinicEvents events) =>
        {
            var (name, phone, address, map) = (input.Name?.Trim() ?? "", input.Phone?.Trim() ?? "",
                input.Address?.Trim() ?? "", input.MapUrl?.Trim() ?? "");
            if (name.Length is < 2 or > 80) return Error("Klinik adı 2–80 karakter olmalı.");
            if (phone.Length is < 7 or > 30) return Error("Telefon numarası yazın.");
            if (address.Length is < 5 or > 200) return Error("Adres 5–200 karakter olmalı.");
            if (map != "" && !(Uri.TryCreate(map, UriKind.Absolute, out var url) && url.Scheme == Uri.UriSchemeHttps))
                return Error("Harita bağlantısı https:// ile başlamalı.");
            var c = await db.Settings.SingleAsync();
            (c.Name, c.Phone, c.Address, c.MapUrl) = (name, phone, address, map);
            await db.SaveChangesAsync();
            events.Publish();
            return Results.NoContent();
        });

        desk.MapGet("/patients", async (string? q, ClinicDb db) =>
        {
            var accounts = await db.Users.Where(u => u.Role == Roles.Patient).ToDictionaryAsync(u => u.Phone, u => u.FullName);
            var visits = (await db.Appointments.AsNoTracking().ToListAsync()).ToLookup(a => a.PatientPhone);

            var text = q?.Trim() ?? "";
            var digits = new string(text.Where(char.IsAsciiDigit).ToArray()).TrimStart('0');
            return accounts.Keys.Union(visits.Select(g => g.Key))
                .Select(phone =>
                {
                    var list = visits[phone].OrderByDescending(a => a.Date).ThenByDescending(a => a.StartMinute).ToList();
                    return new PatientSummary(
                        phone,
                        accounts.GetValueOrDefault(phone) ?? list[0].PatientName,
                        list.Count,
                        list.Count(a => a.Status == AppointmentStatus.NoShow),
                        list.Count > 0 ? list[0].Date : null,
                        accounts.ContainsKey(phone));
                })
                .Where(p => text == ""
                    || Turkish.IndexOf(p.Name, text, CompareOptions.IgnoreCase) >= 0
                    || visits[p.Phone].Any(a => Turkish.IndexOf(a.PatientName, text, CompareOptions.IgnoreCase) >= 0)
                    || (digits.Length >= 3 && p.Phone.Contains(digits)))
                .OrderByDescending(p => p.LastDate).ThenBy(p => p.Name)
                .Take(50);
        });

        desk.MapGet("/patients/{phone}", async (string phone, ClinicDb db) =>
        {
            var account = await db.Users.FirstOrDefaultAsync(u => u.Phone == phone && u.Role == Roles.Patient);
            var list = await db.Appointments.AsNoTracking().Include(a => a.Doctor).Include(a => a.Service)
                .Where(a => a.PatientPhone == phone)
                .OrderByDescending(a => a.Date).ThenByDescending(a => a.StartMinute).ToListAsync();
            if (account is null && list.Count == 0) return Error("Hasta bulunamadı.", 404);
            var note = (await db.PatientRecords.FindAsync(phone))?.Note ?? "";
            return Results.Ok(new PatientDetail(phone, account?.FullName ?? list[0].PatientName, account is not null,
                note, list.Select(a => a.ToDto(false)).ToList()));
        });

        desk.MapPost("/patients/{phone}/reset-code", async (string phone, ClinicDb db, ClinicClock clock) =>
        {
            var user = await db.Users.FirstOrDefaultAsync(u => u.Phone == phone && u.Role == Roles.Patient);
            if (user is null) return Error("Bu hastanın hesabı yok.", 404);
            var code = PasswordReset.Issue(user, clock.UtcNow);
            await db.SaveChangesAsync();
            return Results.Ok(new { code, minutes = PasswordReset.ValidMinutes });
        });

        desk.MapPut("/patients/{phone}/note", async (string phone, NoteInput input, ClinicDb db) =>
        {
            var note = input.Note?.Trim() ?? "";
            if (note.Length > 1000) return Error("Not en fazla 1000 karakter olabilir.");
            if (!await db.Users.AnyAsync(u => u.Phone == phone) && !await db.Appointments.AnyAsync(a => a.PatientPhone == phone))
                return Error("Hasta bulunamadı.", 404);
            var record = await db.PatientRecords.FindAsync(phone);
            if (record is null) db.PatientRecords.Add(record = new PatientRecord { Phone = phone });
            record.Note = note;
            await db.SaveChangesAsync();
            return Results.NoContent();
        });
    }
}
