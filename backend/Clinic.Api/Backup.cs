using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace Clinic.Api;

/// <summary>Günde bir veritabanı kopyası alır, son 14 günü saklar.</summary>
public class DailyBackup(IServiceScopeFactory scopes, IHostEnvironment environment, ILogger<DailyBackup> log) : BackgroundService
{
    private const int Keep = 14;

    protected override async Task ExecuteAsync(CancellationToken stopping)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromHours(1));
        do
        {
            try
            {
                using var scope = scopes.CreateScope();
                var db = scope.ServiceProvider.GetRequiredService<ClinicDb>();
                var clock = scope.ServiceProvider.GetRequiredService<ClinicClock>();
                Run(db.Database.GetConnectionString()!, Path.Combine(environment.ContentRootPath, "App_Data", "backups"), clock.Today);
            }
            catch (Exception ex) when (ex is SqliteException or IOException or UnauthorizedAccessException)
            {
                log.LogError(ex, "Veritabanı yedeği alınamadı.");
            }
        }
        while (await timer.WaitForNextTickAsync(stopping));
    }

    /// <summary>Günün yedeği zaten varsa dokunmaz: gün içinde silinen veri yedekten de silinmesin.</summary>
    public static void Run(string connectionString, string folder, DateOnly today)
    {
        Directory.CreateDirectory(folder);
        var path = Path.Combine(folder, $"clinic-{today:yyyy-MM-dd}.db");
        if (File.Exists(path)) return;

        // Yarım kalan kopya, geçerli yedek sanılmasın diye önce geçici ada yazılır.
        var temporary = path + ".tmp";
        using (var source = new SqliteConnection(connectionString))
        using (var target = new SqliteConnection($"Data Source={temporary};Pooling=False"))
        {
            source.Open();
            target.Open();
            source.BackupDatabase(target);
        }
        File.Move(temporary, path, overwrite: true);
        foreach (var old in Directory.GetFiles(folder, "clinic-*.db").OrderDescending().Skip(Keep)) File.Delete(old);
    }
}
