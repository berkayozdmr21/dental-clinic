using Clinic.Api;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;

namespace Clinic.Tests;

/// <summary>Sabit "şimdi": 14 Aralık 2026 Pazartesi 08:00 (İstanbul).</summary>
file class FixedTime(DateTimeOffset now) : TimeProvider
{
    public override DateTimeOffset GetUtcNow() => now.ToUniversalTime();
}

public class BookingTests : IAsyncLifetime
{
    private static readonly DateOnly Monday = new(2026, 12, 14);
    private static readonly DateOnly Saturday = new(2026, 12, 19);
    private static readonly DateOnly Sunday = new(2026, 12, 20);
    private const int Exam = 1, Root = 4;

    private readonly SqliteConnection _connection = new("Data Source=:memory:");
    private ClinicDb _db = null!;
    private BookingService _booking = null!;

    public async Task InitializeAsync()
    {
        await _connection.OpenAsync();
        _db = new ClinicDb(new DbContextOptionsBuilder<ClinicDb>().UseSqlite(_connection).Options);
        await Seed.RunAsync(_db, new ConfigurationBuilder().Build());
        _booking = Service(new DateTimeOffset(2026, 12, 14, 8, 0, 0, TimeSpan.FromHours(3)));
    }

    public async Task DisposeAsync()
    {
        await _db.DisposeAsync();
        await _connection.DisposeAsync();
    }

    private BookingService Service(DateTimeOffset now) => new(_db, new ClinicClock(new FixedTime(now)), new BookingLock());

    private static BookingRequest Request(DateOnly date, string time, int? doctor = 1, int service = Exam, int patient = 10)
    {
        Scheduling.TryParse(time, out var minute);
        return new BookingRequest(service, doctor, date, minute, patient, "Deneme Hasta", $"5{patient:000000000}", "", "web", false);
    }

    private async Task<List<string>> Times(DateOnly date, int service = Exam, int? doctor = 1) =>
        (await _booking.GetAvailabilityAsync(service, doctor, date, 1))[0].Slots.Select(s => s.Time).ToList();

    [Fact]
    public async Task Sunday_is_closed()
    {
        var day = (await _booking.GetAvailabilityAsync(Exam, null, Sunday, 1))[0];
        Assert.True(day.IsClosed);
        Assert.Empty(day.Slots);
    }

    [Fact]
    public async Task Saturday_ends_at_14()
    {
        Assert.Equal("13:30", (await Times(Saturday))[^1]);
        Assert.Equal("12:30", (await Times(Saturday, Root))[^1]);
    }

    [Fact]
    public async Task Weekday_skips_lunch_break()
    {
        var times = await Times(Monday);
        Assert.Contains("12:00", times);
        Assert.DoesNotContain("12:30", times);
        Assert.DoesNotContain("13:00", times);
        Assert.Contains("13:30", times);
        Assert.Equal("17:30", times[^1]);
    }

    [Fact]
    public async Task Long_treatment_blocks_overlapping_slots_only_for_that_doctor()
    {
        await _booking.BookAsync(Request(Monday, "09:30", service: Root)); // 09:30–11:00
        var times = await Times(Monday);
        Assert.Contains("09:00", times);
        Assert.DoesNotContain("10:30", times);
        Assert.Contains("11:00", times);
        Assert.Contains("10:30", await Times(Monday, doctor: 2));
        await Assert.ThrowsAsync<BookingException>(() => _booking.BookAsync(Request(Monday, "10:00", patient: 11)));
    }

    [Fact]
    public async Task Any_doctor_picks_least_busy_and_slot_closes_when_all_are_taken()
    {
        var ids = new List<int>();
        for (var patient = 1; patient <= 3; patient++)
            ids.Add((await _booking.BookAsync(Request(Monday, "09:00", doctor: null, patient: patient))).DoctorId);
        Assert.Equal([1, 2, 3], ids.Order());
        Assert.DoesNotContain("09:00", await Times(Monday, doctor: null));
    }

    [Fact]
    public async Task Patient_cannot_be_in_two_chairs_or_hold_more_than_three()
    {
        await _booking.BookAsync(Request(Monday, "09:00"));
        await Assert.ThrowsAsync<BookingException>(() => _booking.BookAsync(Request(Monday, "09:00", doctor: 2)));
        await _booking.BookAsync(Request(Monday, "10:00"));
        await _booking.BookAsync(Request(Monday, "11:00"));
        await Assert.ThrowsAsync<BookingException>(() => _booking.BookAsync(Request(Monday, "14:00")));
    }

    [Fact]
    public async Task Past_hours_and_far_dates_are_not_offered()
    {
        _booking = Service(new DateTimeOffset(2026, 12, 14, 11, 0, 0, TimeSpan.FromHours(3)));
        Assert.Equal("11:30", (await Times(Monday))[0]);
        Assert.Empty(await Times(Monday.AddDays(-1)));
        Assert.Empty(await Times(Monday.AddDays(Scheduling.MaxDaysAhead + 1)));
    }

    [Fact]
    public async Task Time_off_removes_slots()
    {
        _db.TimeOffs.Add(new TimeOff { Date = Monday, StartMinute = 0, EndMinute = 24 * 60 });
        await _db.SaveChangesAsync();
        var day = (await _booking.GetAvailabilityAsync(Exam, null, Monday, 1))[0];
        Assert.True(day.IsClosed);
        Assert.Empty(day.Slots);
    }

    [Fact]
    public async Task Cancel_needs_two_hours_notice_and_frees_the_slot()
    {
        var a = await _booking.BookAsync(Request(Monday, "09:30"));
        Assert.False(_booking.CanPatientCancel(a)); // 1,5 saat kaldı
        var later = await _booking.BookAsync(Request(Monday, "15:00"));
        Assert.True(_booking.CanPatientCancel(later));
        await _booking.SetStatusAsync(later.Id, AppointmentStatus.Cancelled);
        Assert.Contains("15:00", await Times(Monday));
    }

    [Theory]
    [InlineData("0 555 111 22 33", "5551112233")]
    [InlineData("+90 (555) 111-22-33", "5551112233")]
    [InlineData("212 000 00 00", null)]
    public void Phone_is_normalized(string input, string? expected) => Assert.Equal(expected, Phone.Normalize(input));

    [Fact]
    public async Task Reschedule_moves_appointment_and_frees_old_slot()
    {
        var a = await _booking.BookAsync(Request(Monday, "10:00"));
        await _booking.SetStatusAsync(a.Id, AppointmentStatus.Confirmed);

        var moved = await _booking.RescheduleAsync(a.Id, 10, false, Monday, 15 * 60);

        Assert.Equal(AppointmentStatus.Pending, moved.Status);
        Assert.Equal("2026-12-14 10:00", moved.MovedFrom);
        var times = await Times(Monday);
        Assert.Contains("10:00", times);
        Assert.DoesNotContain("15:00", times);
    }

    [Fact]
    public async Task Cannot_reschedule_to_a_taken_slot_or_someone_elses_appointment()
    {
        var mine = await _booking.BookAsync(Request(Monday, "10:00"));
        await _booking.BookAsync(Request(Monday, "11:00", patient: 11));

        await Assert.ThrowsAsync<BookingException>(() => _booking.RescheduleAsync(mine.Id, 10, false, Monday, 11 * 60));
        var other = await Assert.ThrowsAsync<BookingException>(() => _booking.RescheduleAsync(mine.Id, 11, false, Monday, 15 * 60));
        Assert.Equal(404, other.Status);
    }

    [Fact]
    public void Reset_code_works_once_and_locks_after_five_wrong_tries()
    {
        var now = new DateTime(2026, 12, 14, 5, 0, 0, DateTimeKind.Utc);
        var user = new User();
        var code = PasswordReset.Issue(user, now);
        Assert.True(PasswordReset.TryUse(user, code, "yeni-sifre-1", now));
        Assert.False(PasswordReset.TryUse(user, code, "yeni-sifre-2", now));

        code = PasswordReset.Issue(user, now);
        Assert.False(PasswordReset.TryUse(user, code, "yeni-sifre-3", now.AddMinutes(PasswordReset.ValidMinutes + 1)));
        var wrong = code == "000000" ? "111111" : "000000";
        for (var i = 0; i < 5; i++) Assert.False(PasswordReset.TryUse(user, wrong, "yeni-sifre-4", now));
        Assert.False(PasswordReset.TryUse(user, code, "yeni-sifre-5", now));
    }

    [Fact]
    public async Task Week_summary_counts_occupancy_without_breaks_or_cancellations()
    {
        var kept = await _booking.BookAsync(Request(Monday, "10:00"));
        var cancelled = await _booking.BookAsync(Request(Monday, "11:00", patient: 11));
        await _booking.SetStatusAsync(cancelled.Id, AppointmentStatus.Cancelled);

        var summary = Summary.Build(Monday,
            await _db.WorkingDays.ToDictionaryAsync(d => d.Day),
            await _db.Doctors.ToListAsync(),
            [new TimeOff { DoctorId = kept.DoctorId, Date = Monday, StartMinute = 12 * 60, EndMinute = 14 * 60 }],
            await _db.Appointments.Include(a => a.Service).ToListAsync());

        Assert.Equal((1, 1, 1), (summary.Total, summary.Pending, summary.Cancelled));
        var mine = summary.Doctors.Single(d => d.DoctorId == kept.DoctorId);
        // 5 gün 8 saat + cumartesi 5 saat; pazartesi izni molayla çakışan kısım iki kez düşülmez.
        Assert.Equal(5 * 480 + 300 - 60, mine.OpenMinutes);
        Assert.Equal(30, mine.BookedMinutes);
    }

    [Fact]
    public async Task Staff_can_move_an_appointment_to_another_doctor_and_it_stays_confirmed()
    {
        var a = await _booking.BookAsync(Request(Monday, "10:00"));

        var moved = await _booking.StaffMoveAsync(a.Id, 2, Monday, 10 * 60);

        Assert.Equal((2, AppointmentStatus.Confirmed), (moved.DoctorId, moved.Status));
        Assert.Contains("10:00", await Times(Monday, doctor: 1));
    }

    [Fact]
    public async Task Family_members_have_their_own_limits()
    {
        for (var i = 0; i < 3; i++) await _booking.BookAsync(Request(Monday.AddDays(i), "10:00"));

        var child = Request(Monday, "10:00", doctor: 2) with { PatientName = "Çocuk Hasta", FamilyMemberId = 5 };
        var booked = await _booking.BookAsync(child);

        Assert.Equal("Çocuk Hasta", booked.PatientName);
        await Assert.ThrowsAsync<BookingException>(() => _booking.BookAsync(Request(Monday.AddDays(3), "10:00")));
    }

    [Fact]
    public void Recall_lists_only_long_absent_patients_without_upcoming_visits()
    {
        var today = new DateOnly(2026, 12, 14);
        Appointment Visit(string name, DateOnly date, AppointmentStatus status = AppointmentStatus.Completed) => new()
        {
            PatientPhone = "5550000000", PatientName = name, Date = date, Status = status, Service = new() { Name = "Muayene" }
        };

        var due = Recall.Due(today,
            [
                Visit("Uzun Süredir", today.AddMonths(-8)),
                Visit("Yakında Geldi", today.AddMonths(-2)),
                Visit("Randevusu Var", today.AddMonths(-9)), Visit("Randevusu Var", today.AddDays(3), AppointmentStatus.Pending),
                Visit("Hiç Gelmedi", today.AddMonths(-9), AppointmentStatus.NoShow)
            ],
            new Dictionary<string, DateOnly?>());

        Assert.Equal("Uzun Süredir", Assert.Single(due).Name);
    }

    [Fact]
    public async Task Booking_the_day_removes_the_waitlist_entry()
    {
        _db.Waitlist.Add(new WaitlistEntry { PatientId = 10, PatientName = "Deneme Hasta", ServiceId = Exam, Date = Monday });
        await _db.SaveChangesAsync();

        await _booking.BookAsync(Request(Monday, "10:00"));

        Assert.Empty(await _db.Waitlist.ToListAsync());
    }

    [Fact]
    public async Task Plan_steps_survive_a_round_trip()
    {
        var plan = new TreatmentPlan { PatientPhone = "5550000000", PatientName = "Deneme", Title = "Kanal", Steps = [new("Seans 1", null)] };
        _db.Plans.Add(plan);
        await _db.SaveChangesAsync();
        plan.Steps = [plan.Steps[0] with { DoneOn = Monday }];
        await _db.SaveChangesAsync();
        _db.ChangeTracker.Clear();

        Assert.Equal(Monday, (await _db.Plans.SingleAsync()).Steps[0].DoneOn);
    }

    [Fact]
    public async Task Attendance_is_asked_the_day_before_and_reset_when_moved()
    {
        var a = await _booking.BookAsync(Request(Monday.AddDays(1), "10:00"));
        Assert.False(_booking.CanAttend(a)); // henüz onaylanmadı
        await _booking.SetStatusAsync(a.Id, AppointmentStatus.Confirmed);
        Assert.True(_booking.CanAttend(a));

        a.AttendConfirmedUtc = DateTime.UtcNow;
        await _db.SaveChangesAsync();
        var moved = await _booking.StaffMoveAsync(a.Id, null, Monday.AddDays(2), 10 * 60);

        Assert.Null(moved.AttendConfirmedUtc);
        Assert.False(_booking.CanAttend(moved)); // iki gün sonrası
    }

    [Fact]
    public async Task Backup_is_taken_once_a_day_and_old_ones_are_dropped()
    {
        var folder = Directory.CreateTempSubdirectory("yedek").FullName;
        var source = $"Data Source={Path.Combine(folder, "kaynak.db")};Pooling=False";
        await using (var connection = new SqliteConnection(source))
        {
            await connection.OpenAsync();
            await new SqliteCommand("CREATE TABLE t (x)", connection).ExecuteNonQueryAsync();
        }

        for (var i = 0; i < 16; i++) DailyBackup.Run(source, Path.Combine(folder, "backups"), Monday.AddDays(i));
        DailyBackup.Run(source, Path.Combine(folder, "backups"), Monday.AddDays(15));

        var files = Directory.GetFiles(Path.Combine(folder, "backups")).Select(Path.GetFileName).Order().ToList();
        Assert.Equal(14, files.Count);
        Assert.Equal("clinic-2026-12-16.db", files[0]);
        Directory.Delete(folder, true);
    }
}
