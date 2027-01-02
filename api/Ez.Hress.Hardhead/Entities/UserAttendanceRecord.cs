namespace Ez.Hress.Hardhead.Entities;

public class UserAttendanceRecord
{
    public int UserID { get; set; }
    public string Username { get; set; } = string.Empty;
    public int? ProfilePhotoId { get; set; }
    public int AttendanceTypeId { get; set; }
    public DateTime Date { get; set; }
}
