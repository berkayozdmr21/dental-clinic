namespace Clinic.Api;

public enum AppointmentStatus { Pending, Confirmed, Completed, Cancelled, NoShow }

public static class Roles
{
    public const string Patient = "Patient";
    public const string Staff = "Staff";
    /// <summary>Yalnızca kendi takvimini gören hekim hesabı.</summary>
    public const string Doctor = "Doctor";
}

public class User
{
    public int Id { get; set; }
    public string FullName { get; set; } = "";
    public string Phone { get; set; } = "";
    public string PasswordHash { get; set; } = "";
    public string Role { get; set; } = Roles.Patient;
    public int? DoctorId { get; set; }
    /// <summary>Klinikten alınan tek kullanımlık şifre sıfırlama kodunun özeti.</summary>
    public string ResetCodeHash { get; set; } = "";
    public DateTime? ResetCodeExpiresUtc { get; set; }
    public int ResetAttempts { get; set; }
    /// <summary>KVKK metninin onaylandığı an.</summary>
    public DateTime? ConsentAtUtc { get; set; }
}

public class Doctor
{
    public int Id { get; set; }
    public string Name { get; set; } = "";
    public string Specialty { get; set; } = "";
    public string Bio { get; set; } = "";
    public string Color { get; set; } = "#0E6F66";
    public bool Active { get; set; } = true;
}

public class Service
{
    public int Id { get; set; }
    public string Name { get; set; } = "";
    public string Description { get; set; } = "";
    public int DurationMinutes { get; set; }
    public bool Active { get; set; } = true;
    /// <summary>Tedavi tamamlanınca hastaya gösterilen öneriler; her satır bir madde.</summary>
    public string CareTips { get; set; } = "";
}

/// <summary>Haftalık çalışma düzeni. Saatler gece yarısından itibaren dakikadır.</summary>
public class WorkingDay
{
    public DayOfWeek Day { get; set; }
    public bool IsClosed { get; set; }
    public int OpenMinute { get; set; }
    public int CloseMinute { get; set; }
    public int? BreakStartMinute { get; set; }
    public int? BreakEndMinute { get; set; }
}

public class TimeOff
{
    public int Id { get; set; }
    /// <summary>null ise tüm klinik kapalıdır (ör. bayram).</summary>
    public int? DoctorId { get; set; }
    public Doctor? Doctor { get; set; }
    public DateOnly Date { get; set; }
    public int StartMinute { get; set; }
    public int EndMinute { get; set; }
    public string Reason { get; set; } = "";
}

public class Appointment
{
    public int Id { get; set; }
    public int DoctorId { get; set; }
    public Doctor Doctor { get; set; } = null!;
    public int ServiceId { get; set; }
    public Service Service { get; set; } = null!;
    /// <summary>Panelden eklenen (telefonla arayan) hastalarda null olabilir.</summary>
    public int? PatientId { get; set; }
    public string PatientName { get; set; } = "";
    public string PatientPhone { get; set; } = "";
    public DateOnly Date { get; set; }
    public int StartMinute { get; set; }
    public int EndMinute { get; set; }
    public AppointmentStatus Status { get; set; }
    public string Note { get; set; } = "";
    public string Source { get; set; } = "web";
    /// <summary>Ertelendiyse önceki "yyyy-MM-dd HH:mm".</summary>
    public string MovedFrom { get; set; } = "";
    /// <summary>Hesap sahibi yerine bir aile üyesi içinse dolu; adı PatientName'dedir.</summary>
    public int? FamilyMemberId { get; set; }
    /// <summary>Hastanın "geliyorum" dediği an.</summary>
    public DateTime? AttendConfirmedUtc { get; set; }
    public DateTime CreatedAtUtc { get; set; }
}

/// <summary>Kliniğin hasta için tuttuğu özel not. Hesabı olmayan (telefonla arayan) hastalar da olduğu için anahtar telefondur.</summary>
public class PatientRecord
{
    public string Phone { get; set; } = "";
    public string Note { get; set; } = "";
    /// <summary>Kontrole çağırmak için en son arandığı gün.</summary>
    public DateOnly? RecallCalledOn { get; set; }
}

/// <summary>Panelden değiştirilen klinik bilgileri (tek satır).</summary>
public class ClinicSettings
{
    public int Id { get; set; }
    public string Name { get; set; } = "";
    public string Phone { get; set; } = "";
    public string Address { get; set; } = "";
    public string MapUrl { get; set; } = "";
}

public class FamilyMember
{
    public int Id { get; set; }
    public int UserId { get; set; }
    public string FullName { get; set; } = "";
}

/// <summary>Dolu bir gün için "yer açılırsa haber ver" kaydı.</summary>
public class WaitlistEntry
{
    public int Id { get; set; }
    public int PatientId { get; set; }
    public string PatientName { get; set; } = "";
    public int? FamilyMemberId { get; set; }
    public int ServiceId { get; set; }
    public Service Service { get; set; } = null!;
    /// <summary>null: hekim fark etmez.</summary>
    public int? DoctorId { get; set; }
    public DateOnly Date { get; set; }
}

public record PlanStep(string Title, DateOnly? DoneOn);

/// <summary>Birkaç seans süren tedavinin adımları.</summary>
public class TreatmentPlan
{
    public int Id { get; set; }
    /// <summary>Hastanın hesabı varsa dolu; hasta planı yalnızca bununla görür.</summary>
    public int? PatientId { get; set; }
    public string PatientPhone { get; set; } = "";
    public string PatientName { get; set; } = "";
    public string Title { get; set; } = "";
    public List<PlanStep> Steps { get; set; } = [];
}
