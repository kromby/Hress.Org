using Ez.Hress.Hardhead.Entities;
using Ez.Hress.Hardhead.UseCases;
using Ez.Hress.Shared.Entities;
using Ez.Hress.Shared.UseCases;
using Microsoft.Extensions.Logging;
using Moq;

namespace Ez.Hress.UnitTest.Hardhead;

public class HardheadStatisticsInteractorTests
{
    private readonly Mock<IHardheadStatisticsDataAccess> _statsDataAccess = new();
    private readonly Mock<IHardheadDataAccess> _hardheadDataAccess = new();
    private readonly Mock<ITypeInteractor> _typeInteractor = new();
    private readonly Mock<ILogger<HardheadStatisticsInteractor>> _log = new();

    [Fact]
    public async Task GetUserStatisticsSummaryAsync_ComputesAllTenPeriodsFromOneQuery()
    {
        // ARRANGE
        const int userId = 2637;
        var currentYear = DateTime.Today.Year;
        var records = new List<UserAttendanceRecord>
        {
            // Hosted this year (counts as both gestur and gestgjafi)
            new() { UserID = userId, Username = "kromby", AttendanceTypeId = 53, Date = new DateTime(currentYear, 1, 15) },
            // Guest 1 year ago (within Last2, Last5, Last10, All)
            new() { UserID = userId, Username = "kromby", AttendanceTypeId = 52, Date = new DateTime(currentYear - 1, 6, 1) },
            // Hosted 4 years ago (within Last5, Last10, All)
            new() { UserID = userId, Username = "kromby", AttendanceTypeId = 53, Date = new DateTime(currentYear - 4, 3, 10) },
            // Guest 12 years ago (All only)
            new() { UserID = userId, Username = "kromby", AttendanceTypeId = 52, Date = new DateTime(currentYear - 12, 9, 20) },
        };

        _statsDataAccess
            .Setup(d => d.GetUserAttendanceRecordsAsync(userId))
            .ReturnsAsync(records);
        _typeInteractor
            .Setup(t => t.GetEzType(52))
            .ReturnsAsync(new TypeEntity(52, "Gestur", "REP_U_GUEST"));
        _typeInteractor
            .Setup(t => t.GetEzType(53))
            .ReturnsAsync(new TypeEntity(53, "Gestgjafi", "REP_U_HOST"));

        var interactor = new HardheadStatisticsInteractor(
            _statsDataAccess.Object,
            _hardheadDataAccess.Object,
            _typeInteractor.Object,
            _log.Object);

        // ACT
        var summary = await interactor.GetUserStatisticsSummaryAsync(userId);

        // ASSERT
        Assert.Equal(10, summary.Count);
        _statsDataAccess.Verify(d => d.GetUserAttendanceRecordsAsync(userId), Times.Once);
        _statsDataAccess.Verify(d => d.GetUserStatistic(It.IsAny<DateTime>(), It.IsAny<int>()), Times.Never);

        // Guest (52) includes both guest (52) and host (53)
        Assert.Equal(("gestur", "All", 4), (summary[0].TypeName, summary[0].PeriodTypeName, ((StatisticUserEntity)summary[0].List[0]).AttendedCount));
        Assert.Equal(("gestur", "Last10", 3), (summary[1].TypeName, summary[1].PeriodTypeName, ((StatisticUserEntity)summary[1].List[0]).AttendedCount));
        Assert.Equal(("gestur", "Last5", 3), (summary[2].TypeName, summary[2].PeriodTypeName, ((StatisticUserEntity)summary[2].List[0]).AttendedCount));
        Assert.Equal(("gestur", "Last2", 2), (summary[3].TypeName, summary[3].PeriodTypeName, ((StatisticUserEntity)summary[3].List[0]).AttendedCount));
        Assert.Equal(("gestur", "ThisYear", 1), (summary[4].TypeName, summary[4].PeriodTypeName, ((StatisticUserEntity)summary[4].List[0]).AttendedCount));

        // Host (53) includes only host (53)
        Assert.Equal(("gestgjafi", "All", 2), (summary[5].TypeName, summary[5].PeriodTypeName, ((StatisticUserEntity)summary[5].List[0]).AttendedCount));
        Assert.Equal(("gestgjafi", "Last10", 2), (summary[6].TypeName, summary[6].PeriodTypeName, ((StatisticUserEntity)summary[6].List[0]).AttendedCount));
        Assert.Equal(("gestgjafi", "Last5", 2), (summary[7].TypeName, summary[7].PeriodTypeName, ((StatisticUserEntity)summary[7].List[0]).AttendedCount));
        Assert.Equal(("gestgjafi", "Last2", 1), (summary[8].TypeName, summary[8].PeriodTypeName, ((StatisticUserEntity)summary[8].List[0]).AttendedCount));
        Assert.Equal(("gestgjafi", "ThisYear", 1), (summary[9].TypeName, summary[9].PeriodTypeName, ((StatisticUserEntity)summary[9].List[0]).AttendedCount));
    }

    [Fact]
    public async Task GetUserStatisticsSummaryAsync_NoAttendances_ReturnsTenEmptyPeriodRows()
    {
        // ARRANGE
        const int userId = 9999;
        _statsDataAccess
            .Setup(d => d.GetUserAttendanceRecordsAsync(userId))
            .ReturnsAsync(new List<UserAttendanceRecord>());
        _typeInteractor
            .Setup(t => t.GetEzType(52))
            .ReturnsAsync(new TypeEntity(52, "Gestur", "REP_U_GUEST"));
        _typeInteractor
            .Setup(t => t.GetEzType(53))
            .ReturnsAsync(new TypeEntity(53, "Gestgjafi", "REP_U_HOST"));

        var interactor = new HardheadStatisticsInteractor(
            _statsDataAccess.Object,
            _hardheadDataAccess.Object,
            _typeInteractor.Object,
            _log.Object);

        // ACT
        var summary = await interactor.GetUserStatisticsSummaryAsync(userId);

        // ASSERT
        Assert.Equal(10, summary.Count);
        Assert.All(summary, item => Assert.Empty(item.List));
        _statsDataAccess.Verify(d => d.GetUserAttendanceRecordsAsync(userId), Times.Once);
    }
}
