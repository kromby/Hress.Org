using Ez.Hress.Events.Entities;
using Ez.Hress.Events.UseCases;
using Microsoft.Extensions.Logging;
using Moq;

namespace Ez.Hress.UnitTest.Events;

public class EventInteractorTests
{
    private static readonly DateTime Today = new(2026, 11, 20);

    private readonly Mock<IEventDataAccess> _dataAccess = new();
    private int _localOffsetHours = 5;

    private EventInteractor CreateInteractor(DateTimeOffset? now = null)
    {
        var timeProvider = new Mock<TimeProvider>();
        timeProvider.Setup(t => t.GetUtcNow()).Returns(now ?? new DateTimeOffset(2026, 11, 20, 21, 30, 0, TimeSpan.Zero));
        // A machine that isn't on Icelandic time, so using its local day would fail the tests.
        timeProvider.Setup(t => t.LocalTimeZone).Returns(TimeZoneInfo.CreateCustomTimeZone("Test", TimeSpan.FromHours(_localOffsetHours), "Test", "Test"));
        return new EventInteractor(_dataAccess.Object, Mock.Of<ILogger<EventInteractor>>(), timeProvider.Object);
    }

    [Theory]
    [InlineData(false, false, 20)]
    [InlineData(false, true, 20)]
    [InlineData(true, true, 50)]
    public async Task GetUpcomingEvents_AsksForWhatTheCallerMaySee(bool includeNotShown, bool isAuthenticated, int expectedTop)
    {
        IList<Event> events = [new Event { ID = 1 }, new Event { ID = 2 }];
        _dataAccess.Setup(d => d.GetUpcomingEvents(Today, includeNotShown, isAuthenticated, expectedTop)).ReturnsAsync(events);

        var result = await CreateInteractor().GetUpcomingEventsAsync(includeNotShown, isAuthenticated);

        Assert.Same(events, result);
    }

    [Theory]
    [InlineData(0, 0, 0)]
    [InlineData(23, 59, 59)]
    public async Task GetUpcomingEvents_TodayStartsAtMidnightInIceland(int hour, int minute, int second)
    {
        var now = new DateTimeOffset(2026, 11, 20, hour, minute, second, TimeSpan.Zero);
        // Behind Iceland just after midnight and ahead just before it, so the local day is always another day.
        _localOffsetHours = hour == 0 ? -5 : 5;

        await CreateInteractor(now).GetUpcomingEventsAsync(false, false);

        _dataAccess.Verify(d => d.GetUpcomingEvents(Today, false, false, 20), Times.Once);
    }

    [Fact]
    public async Task GetUpcomingEvents_NotShownWhenLoggedOut_Throws()
    {
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => CreateInteractor().GetUpcomingEventsAsync(true, false));

        _dataAccess.VerifyNoOtherCalls();
    }

    [Theory]
    [InlineData(true, false)]
    [InlineData(true, true)]
    [InlineData(false, true)]
    public async Task GetEvent_VisibleToCaller_ReturnsEvent(bool isPublic, bool isAuthenticated)
    {
        var entity = new Event { ID = 7, IsPublic = isPublic };
        _dataAccess.Setup(d => d.GetEvent(7)).ReturnsAsync(entity);

        Assert.Same(entity, await CreateInteractor().GetEventAsync(7, isAuthenticated));
    }

    [Fact]
    public async Task GetEvent_PrivateWhenLoggedOut_ReturnsNull()
    {
        _dataAccess.Setup(d => d.GetEvent(7)).ReturnsAsync(new Event { ID = 7, IsPublic = false });

        Assert.Null(await CreateInteractor().GetEventAsync(7, false));
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task GetEvent_Unknown_ReturnsNull(bool isAuthenticated)
    {
        _dataAccess.Setup(d => d.GetEvent(7)).ReturnsAsync((Event?)null);

        Assert.Null(await CreateInteractor().GetEventAsync(7, isAuthenticated));
    }
}
