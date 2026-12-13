namespace Clinic.Api;

public record RecallDue(string Phone, string Name, DateOnly LastVisit, string LastService, DateOnly? CalledOn);

/// <summary>Altı aydır gelmeyen ve önünde randevusu olmayan hastalar.</summary>
public static class Recall
{
    public const int Months = 6;

    /// <param name="appointments">Tüm randevular (Service yüklü).</param>
    public static List<RecallDue> Due(DateOnly today, IEnumerable<Appointment> appointments, IReadOnlyDictionary<string, DateOnly?> calledOn) =>
        appointments
            .Where(a => a.Status is not (AppointmentStatus.Cancelled or AppointmentStatus.NoShow))
            // Aile üyeleri aynı telefonu paylaşır; her kişi ayrı takip edilir.
            .GroupBy(a => (a.PatientPhone, a.PatientName))
            .Where(g => !g.Any(a => a.Date >= today))
            .Select(g => g.OrderByDescending(a => a.Date).ThenByDescending(a => a.StartMinute).First())
            .Where(last => last.Date < today.AddMonths(-Months))
            .OrderBy(last => last.Date)
            .Select(last => new RecallDue(last.PatientPhone, last.PatientName, last.Date, last.Service.Name,
                calledOn.GetValueOrDefault(last.PatientPhone)))
            .ToList();
}
