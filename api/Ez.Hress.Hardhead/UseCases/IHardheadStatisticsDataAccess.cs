using Ez.Hress.Hardhead.Entities;

namespace Ez.Hress.Hardhead.UseCases;

public interface IHardheadStatisticsDataAccess
{
    Task<IList<StatisticBase>> GetUserStatistic(DateTime fromDate, int attendanceTypeId);

    Task<IList<UserAttendanceRecord>> GetUserAttendanceRecordsAsync(int userId);

    Task<IList<StatisticBase>> GetAttendanceStatistic(DateTime fromDate);
}
