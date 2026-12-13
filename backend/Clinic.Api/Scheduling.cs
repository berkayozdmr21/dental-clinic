using System.Globalization;

namespace Clinic.Api;

public static class Scheduling
{
    public const int SlotStep = 30;
    public const int MaxDaysAhead = 60;
    public const int CancelNoticeMinutes = 120;
    public const int MaxUpcomingPerPatient = 3;

    public static bool Overlaps(int startA, int endA, int startB, int endB) => startA < endB && startB < endA;

    /// <summary>Bir tedavinin o gün sığabileceği başlangıç dakikaları.</summary>
    public static IEnumerable<int> FreeStarts(
        WorkingDay day, int duration, IReadOnlyCollection<(int Start, int End)> busy, int earliest = 0)
    {
        if (day.IsClosed || duration <= 0) yield break;
        for (var start = day.OpenMinute; start + duration <= day.CloseMinute; start += SlotStep)
        {
            var end = start + duration;
            if (start < earliest) continue;
            if (day.BreakStartMinute is int bs && day.BreakEndMinute is int be && Overlaps(start, end, bs, be)) continue;
            if (busy.Any(b => Overlaps(start, end, b.Start, b.End))) continue;
            yield return start;
        }
    }

    public static string Format(int minute) => $"{minute / 60:00}:{minute % 60:00}";

    public static bool TryParse(string? text, out int minute)
    {
        minute = 0;
        if (!TimeOnly.TryParseExact(text, "HH:mm", CultureInfo.InvariantCulture, DateTimeStyles.None, out var t)) return false;
        minute = t.Hour * 60 + t.Minute;
        return true;
    }
}

/// <summary>Kliniğin saat dilimindeki "şimdi".</summary>
public class ClinicClock(TimeProvider time)
{
    private static readonly TimeZoneInfo Zone = TimeZoneInfo.FindSystemTimeZoneById("Europe/Istanbul");

    public DateTime Now => TimeZoneInfo.ConvertTime(time.GetUtcNow(), Zone).DateTime;
    public DateTime UtcNow => time.GetUtcNow().UtcDateTime;
    public DateOnly Today => DateOnly.FromDateTime(Now);
    public int MinuteOfDay => Now.Hour * 60 + Now.Minute;
}
