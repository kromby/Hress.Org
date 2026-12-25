using Ez.Hress.Events.Entities;
using Ez.Hress.Events.UseCases;
using Ez.Hress.Shared.Entities;
using Microsoft.Extensions.Logging;
using Moq;

namespace Ez.Hress.UnitTest.Events;

public class EventRsvpInteractorTests
{
    private const int EventId = 7;
    private const int UserId = 2630;

    private readonly Mock<IEventDataAccess> _events = new();
    private readonly Mock<IEventRsvpDataAccess> _rsvps = new();
    private readonly List<EventRsvp> _stored = [new() { User = new UserBasicEntity { ID = 1 }, Answer = RsvpAnswers.Yes }];

    public EventRsvpInteractorTests()
    {
        _events.Setup(e => e.GetEvent(EventId)).ReturnsAsync(new Event { ID = EventId, Date = new DateTime(2026, 11, 20, 19, 0, 0) });
        _rsvps.Setup(r => r.GetRsvps(EventId)).ReturnsAsync(_stored);
    }

    private EventRsvpInteractor CreateInteractor(string now = "2026-11-18T12:00:00Z")
    {
        var timeProvider = new Mock<TimeProvider>();
        timeProvider.Setup(t => t.GetUtcNow()).Returns(DateTimeOffset.Parse(now));
        return new EventRsvpInteractor(_events.Object, _rsvps.Object, Mock.Of<ILogger<EventRsvpInteractor>>(), timeProvider.Object);
    }

    private void VerifyNothingSaved() =>
        _rsvps.Verify(r => r.SaveRsvp(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<string>(), It.IsAny<DateTime>()), Times.Never);

    [Fact]
    public async Task Get_ReturnsTheAnswers()
    {
        Assert.Same(_stored, await CreateInteractor().GetRsvpsAsync(EventId));
    }

    [Fact]
    public async Task UnknownEvent_ReturnsNull()
    {
        Assert.Null(await CreateInteractor().GetRsvpsAsync(8));
        Assert.Null(await CreateInteractor().SaveRsvpAsync(8, RsvpAnswers.Yes, UserId));

        VerifyNothingSaved();
    }

    [Theory]
    [InlineData("yes")]
    [InlineData("maybe")]
    [InlineData("no")]
    public async Task Save_SavesTheUsersOwnAnswer_AndReturnsAll(string answer)
    {
        var result = await CreateInteractor().SaveRsvpAsync(EventId, answer, UserId);

        Assert.Same(_stored, result);
        _rsvps.Verify(r => r.SaveRsvp(EventId, UserId, answer, new DateTime(2026, 11, 18, 12, 0, 0)), Times.Once);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("YES")]
    [InlineData("perhaps")]
    public async Task Save_UnknownAnswer_Throws(string? answer)
    {
        await Assert.ThrowsAsync<ArgumentException>(() => CreateInteractor().SaveRsvpAsync(EventId, answer, UserId));

        VerifyNothingSaved();
    }

    [Fact]
    public async Task Save_EventEarlierToday_CanStillBeAnswered()
    {
        await CreateInteractor("2026-11-20T23:59:59Z").SaveRsvpAsync(EventId, RsvpAnswers.No, UserId);

        _rsvps.Verify(r => r.SaveRsvp(EventId, UserId, RsvpAnswers.No, It.IsAny<DateTime>()), Times.Once);
    }

    [Fact]
    public async Task Save_EventThatIsOver_Throws()
    {
        await Assert.ThrowsAsync<ArgumentException>(() => CreateInteractor("2026-11-21T00:00:00Z").SaveRsvpAsync(EventId, RsvpAnswers.Yes, UserId));

        VerifyNothingSaved();
    }
}
