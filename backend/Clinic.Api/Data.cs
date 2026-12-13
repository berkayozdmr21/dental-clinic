using System.Text.Json;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;

namespace Clinic.Api;

public class ClinicDb(DbContextOptions<ClinicDb> options) : DbContext(options)
{
    public DbSet<User> Users => Set<User>();
    public DbSet<Doctor> Doctors => Set<Doctor>();
    public DbSet<Service> Services => Set<Service>();
    public DbSet<WorkingDay> WorkingDays => Set<WorkingDay>();
    public DbSet<TimeOff> TimeOffs => Set<TimeOff>();
    public DbSet<Appointment> Appointments => Set<Appointment>();
    public DbSet<PatientRecord> PatientRecords => Set<PatientRecord>();
    public DbSet<ClinicSettings> Settings => Set<ClinicSettings>();
    public DbSet<FamilyMember> FamilyMembers => Set<FamilyMember>();
    public DbSet<WaitlistEntry> Waitlist => Set<WaitlistEntry>();
    public DbSet<TreatmentPlan> Plans => Set<TreatmentPlan>();

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.Entity<User>().HasIndex(x => x.Phone).IsUnique();
        b.Entity<WorkingDay>().HasKey(x => x.Day);
        b.Entity<PatientRecord>().HasKey(x => x.Phone);
        b.Entity<ClinicSettings>().ToTable("ClinicSettings");
        b.Entity<FamilyMember>().ToTable("FamilyMembers").HasIndex(x => x.UserId);
        b.Entity<WaitlistEntry>().ToTable("Waitlist").HasIndex(x => x.PatientId);
        b.Entity<TreatmentPlan>().ToTable("Plans").HasIndex(x => x.PatientPhone);
        // Adımlar tek sütunda JSON olarak tutulur.
        b.Entity<TreatmentPlan>().Property(x => x.Steps).HasConversion(
            steps => JsonSerializer.Serialize(steps, JsonSerializerOptions.Default),
            json => JsonSerializer.Deserialize<List<PlanStep>>(json, JsonSerializerOptions.Default)!,
            new ValueComparer<List<PlanStep>>((a, b) => a!.SequenceEqual(b!), v => v.Aggregate(0, (h, s) => HashCode.Combine(h, s)), v => v.ToList()));
        b.Entity<Appointment>().Property(x => x.Status).HasConversion<string>();
        b.Entity<Appointment>().HasIndex(x => new { x.Date, x.DoctorId });
        b.Entity<Appointment>().HasIndex(x => x.PatientId);
    }
}

public static class Seed
{
    public static async Task RunAsync(ClinicDb db, IConfiguration config)
    {
        await db.Database.EnsureCreatedAsync();
        await SchemaUpgrade.RunAsync(db);

        if (!await db.WorkingDays.AnyAsync())
        {
            foreach (var day in Enum.GetValues<DayOfWeek>())
            {
                db.WorkingDays.Add(day switch
                {
                    DayOfWeek.Sunday => new WorkingDay { Day = day, IsClosed = true },
                    DayOfWeek.Saturday => new WorkingDay { Day = day, OpenMinute = 9 * 60, CloseMinute = 14 * 60 },
                    _ => new WorkingDay
                    {
                        Day = day, OpenMinute = 9 * 60, CloseMinute = 18 * 60,
                        BreakStartMinute = 12 * 60 + 30, BreakEndMinute = 13 * 60 + 30
                    }
                });
            }
        }

        if (!await db.Doctors.AnyAsync())
        {
            db.Doctors.AddRange(
                new Doctor { Name = "Dt. Elif Aksoy", Specialty = "Restoratif diş tedavisi", Color = "#0E6F66", Bio = "Dolgu ve estetik onarım. Her adımı yapmadan önce anlatır." },
                new Doctor { Name = "Dt. Mert Kaya", Specialty = "Kanal tedavisi", Color = "#A63C1B", Bio = "Endodonti. Uzun seanslarda mola vermeyi unutmaz." },
                new Doctor { Name = "Dt. Zeynep Demir", Specialty = "Ortodonti", Color = "#3A3FA8", Bio = "Tel ve şeffaf plak takibi, çocuk hastalar." });
        }

        if (!await db.Services.AnyAsync())
        {
            db.Services.AddRange(
                new Service { Name = "Muayene", DurationMinutes = 30, Description = "Genel kontrol ve tedavi planı." },
                new Service { Name = "Diş taşı temizliği", DurationMinutes = 30, Description = "Tartar temizliği ve parlatma." },
                new Service { Name = "Dolgu", DurationMinutes = 60, Description = "Çürüğün temizlenip dişin onarılması." },
                new Service { Name = "Kanal tedavisi", DurationMinutes = 90, Description = "İltihaplı sinirin temizlenmesi." },
                new Service { Name = "Diş beyazlatma", DurationMinutes = 60, Description = "Klinikte uygulanan beyazlatma." },
                new Service { Name = "Ortodonti kontrolü", DurationMinutes = 30, Description = "Tel veya plak takibi." });
            foreach (var service in db.Services.Local) service.CareTips = CareTips.Defaults[service.Name];
        }

        // İlk açılışta appsettings.json değerleri alınır; sonrası panelden yönetilir.
        if (!await db.Settings.AnyAsync())
            db.Settings.Add(new ClinicSettings
            {
                Id = 1, Name = config["Clinic:Name"] ?? "", Phone = config["Clinic:Phone"] ?? "", Address = config["Clinic:Address"] ?? ""
            });

        // Yalnızca yerel deneme hesabı: bilgiler appsettings.Development.json içinde.
        var phone = config["Seed:AdminPhone"];
        var password = config["Seed:AdminPassword"];
        if (phone is not null && password is not null && !await db.Users.AnyAsync(u => u.Role == Roles.Staff))
        {
            var admin = new User { FullName = "Klinik Yönetimi", Phone = phone, Role = Roles.Staff };
            admin.PasswordHash = new PasswordHasher<User>().HashPassword(admin, password);
            db.Users.Add(admin);
        }

        await db.SaveChangesAsync();
    }
}

/// <summary>EnsureCreated var olan veritabanına sütun eklemez; yeni alanlar veri silinmeden burada eklenir.</summary>
public static class SchemaUpgrade
{
    public static async Task RunAsync(ClinicDb db)
    {
        await AddColumnAsync(db, "Appointments", "MovedFrom", "TEXT NOT NULL DEFAULT ''");
        await db.Database.ExecuteSqlRawAsync(
            "CREATE TABLE IF NOT EXISTS PatientRecords (Phone TEXT NOT NULL PRIMARY KEY, Note TEXT NOT NULL)");
        await AddColumnAsync(db, "PatientRecords", "RecallCalledOn", "TEXT NULL");
        await AddColumnAsync(db, "Users", "ResetCodeHash", "TEXT NOT NULL DEFAULT ''");
        await AddColumnAsync(db, "Users", "ResetCodeExpiresUtc", "TEXT NULL");
        await AddColumnAsync(db, "Users", "ResetAttempts", "INTEGER NOT NULL DEFAULT 0");
        await AddColumnAsync(db, "Users", "ConsentAtUtc", "TEXT NULL");
        await AddColumnAsync(db, "Users", "DoctorId", "INTEGER NULL");
        await AddColumnAsync(db, "Appointments", "FamilyMemberId", "INTEGER NULL");
        await AddColumnAsync(db, "Appointments", "AttendConfirmedUtc", "TEXT NULL");
        await db.Database.ExecuteSqlRawAsync(
            "CREATE TABLE IF NOT EXISTS FamilyMembers (Id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT, UserId INTEGER NOT NULL, FullName TEXT NOT NULL)");
        await db.Database.ExecuteSqlRawAsync(
            "CREATE TABLE IF NOT EXISTS Waitlist (Id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT, PatientId INTEGER NOT NULL, PatientName TEXT NOT NULL, FamilyMemberId INTEGER NULL, ServiceId INTEGER NOT NULL, DoctorId INTEGER NULL, Date TEXT NOT NULL)");
        await db.Database.ExecuteSqlRawAsync(
            "CREATE TABLE IF NOT EXISTS Plans (Id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT, PatientId INTEGER NULL, PatientPhone TEXT NOT NULL, PatientName TEXT NOT NULL, Title TEXT NOT NULL, Steps TEXT NOT NULL)");
        if (await AddColumnAsync(db, "Services", "CareTips", "TEXT NOT NULL DEFAULT ''"))
        {
            foreach (var service in await db.Services.ToListAsync())
                service.CareTips = CareTips.Defaults.GetValueOrDefault(service.Name, "");
            await db.SaveChangesAsync();
        }
        await db.Database.ExecuteSqlRawAsync(
            "CREATE TABLE IF NOT EXISTS ClinicSettings (Id INTEGER NOT NULL PRIMARY KEY, Name TEXT NOT NULL, Phone TEXT NOT NULL, Address TEXT NOT NULL, MapUrl TEXT NOT NULL)");
    }

    /// <returns>Sütun şimdi eklendiyse true.</returns>
    private static async Task<bool> AddColumnAsync(ClinicDb db, string table, string column, string type)
    {
        var exists = await db.Database
            .SqlQuery<int>($"SELECT COUNT(*) AS Value FROM pragma_table_info({table}) WHERE name = {column}")
            .SingleAsync() > 0;
        if (exists) return false;
        // Adlar yalnızca bu dosyadaki sabitlerden gelir.
#pragma warning disable EF1002
        await db.Database.ExecuteSqlRawAsync($"ALTER TABLE {table} ADD COLUMN {column} {type}");
#pragma warning restore EF1002
        return true;
    }
}
