namespace Clinic.Api;

public record RegisterInput(string? FullName, string? Phone, string? Password, bool Consent);
public record LoginInput(string? Phone, string? Password);
public record ResetInput(string? Phone, string? Code, string? Password);
public record UserDto(int Id, string FullName, string Phone, string Role);
public record AuthDto(string Token, UserDto User);

public record DoctorDto(int Id, string Name, string Specialty, string Bio, string Color, bool Active);
public record DoctorInput(string? Name, string? Specialty, string? Bio, string? Color, bool Active);
public record ServiceDto(int Id, string Name, string Description, int DurationMinutes, bool Active, string CareTips);
public record ServiceInput(string? Name, string? Description, int DurationMinutes, bool Active, string? CareTips);
public record HoursDto(DayOfWeek Day, bool IsClosed, string Open, string Close, string? BreakStart, string? BreakEnd);
public record ClinicDto(string Name, string Phone, string Address, string MapUrl, List<HoursDto> Hours);
public record ClinicInput(string? Name, string? Phone, string? Address, string? MapUrl);

public record CreateAppointmentInput(int ServiceId, int? DoctorId, DateOnly Date, string? Time, string? Note, string? Source, int? FamilyMemberId);
public record FamilyInput(string? FullName);
public record FamilyDto(int Id, string FullName);
public record StaffAppointmentInput(int ServiceId, int? DoctorId, DateOnly Date, string? Time, string? Note, string? PatientName, string? PatientPhone);
public record RescheduleInput(DateOnly Date, string? Time, bool AnyDoctor);
public record DoctorAccountInput(string? Phone, string? Password);
public record NoteInput(string? Note);
public record PatientSummary(string Phone, string Name, int Visits, int NoShows, DateOnly? LastDate, bool HasAccount);
public record PatientDetail(string Phone, string Name, bool HasAccount, string Note, List<AppointmentDto> Appointments);
public record MoveInput(DateOnly Date, string? Time, int? DoctorId);
public record WaitlistInput(int ServiceId, int? DoctorId, DateOnly Date, int? FamilyMemberId);
public record WaitlistDto(int Id, DateOnly Date, int ServiceId, string ServiceName, int? DoctorId, string DoctorName,
    int? FamilyMemberId, string PatientName, string PatientPhone, int FreeSlots);
public record PlanInput(string? Phone, string? Name, string? Title, List<string>? Steps);
public record StepInput(bool Done);
public record StatusInput(AppointmentStatus Status);
public record TimeOffInput(int? DoctorId, DateOnly Date, string? Start, string? End, string? Reason);
public record TimeOffDto(int Id, int? DoctorId, string DoctorName, DateOnly Date, string Start, string End, string Reason);

public record AppointmentDto(
    int Id, DateOnly Date, string Start, string End, AppointmentStatus Status,
    int DoctorId, string DoctorName, string DoctorColor, int ServiceId, string ServiceName,
    string PatientName, string PatientPhone, string Note, string Source, bool CanCancel, string MovedFrom, string CareTips, string ForName, bool Attending, bool CanAttend);

public static class Mapping
{
    public static UserDto ToDto(this User u) => new(u.Id, u.FullName, u.Phone, u.Role);
    public static DoctorDto ToDto(this Doctor d) => new(d.Id, d.Name, d.Specialty, d.Bio, d.Color, d.Active);
    public static ServiceDto ToDto(this Service s) => new(s.Id, s.Name, s.Description, s.DurationMinutes, s.Active, s.CareTips);

    public static HoursDto ToDto(this WorkingDay d) => new(
        d.Day, d.IsClosed, Scheduling.Format(d.OpenMinute), Scheduling.Format(d.CloseMinute),
        d.BreakStartMinute is int bs ? Scheduling.Format(bs) : null,
        d.BreakEndMinute is int be ? Scheduling.Format(be) : null);

    public static AppointmentDto ToDto(this Appointment a, bool canCancel, bool canAttend = false) => new(
        a.Id, a.Date, Scheduling.Format(a.StartMinute), Scheduling.Format(a.EndMinute), a.Status,
        a.DoctorId, a.Doctor.Name, a.Doctor.Color, a.ServiceId, a.Service.Name,
        a.PatientName, a.PatientPhone, a.Note, a.Source, canCancel, a.MovedFrom,
        a.Status == AppointmentStatus.Completed ? a.Service.CareTips : "",
        a.FamilyMemberId is null ? "" : a.PatientName,
        a.AttendConfirmedUtc is not null, canAttend);
}
