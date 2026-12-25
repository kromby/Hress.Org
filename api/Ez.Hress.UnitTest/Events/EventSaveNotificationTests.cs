using Ez.Hress.Events.Entities;
using Ez.Hress.Events.UseCases;
using Ez.Hress.Notifications.Entities;
using Ez.Hress.Notifications.UseCases;
using Microsoft.Extensions.Logging;
using Moq;

namespace Ez.Hress.UnitTest.Events;

public class EventSaveNotificationTests
{
    private const int EventId = 7;
    private const int UserId = 2630;

    private readonly Mock<IEventDataAccess> _events = new();
    private readonly Mock<INotificationDataAccess> _notifications = new();
    private readonly Mock<IPushQueue> _queue = new();
    private readonly List<Notification> _sent = [];
    private Event? _stored;

    public EventSaveNotificationTests()
    {
        _events.Setup(d => d.CreateEvent(It.IsAny<Event>())).Callback<Event>(Store).ReturnsAsync(EventId);
        _events.Setup(d => d.UpdateEvent(It.IsAny<Event>())).Callback<Event>(Store).ReturnsAsync(true);
        _events.Setup(d => d.GetEvent(EventId)).ReturnsAsync(() => _stored);
        _notifications.Setup(n => n.SaveAsync(It.IsAny<Notification>()))
            .ReturnsAsync((Notification n) => { _sent.Add(n); n.ID = "id"; return n; });
    }

    private void Store(Event entity)
    {
        entity.ID = EventId;
        _stored = entity;
    }

    private EventInteractor CreateInteractor(string now, TimeSpan? notifyTimeout = null)
    {
        var timeProvider = new Mock<TimeProvider>();
        timeProvider.Setup(t => t.GetUtcNow()).Returns(DateTimeOffset.Parse(now + "Z"));
        return new EventInteractor(_events.Object, EventNotificationMocks.CreateInteractor(_notifications.Object, _queue.Object),
            Mock.Of<ILogger<EventInteractor>>(), timeProvider.Object, notifyTimeout);
    }

    // Shown from 14 November.
    private static EventInput Input(string date = "2026-11-20T19:00:00", string? location = "Perlan", string name = "Þorrablót") =>
        new() { Name = name, Date = date, Location = location, DaysShownBefore = 6 };

    private void StoreExisting(string date = "2026-11-20T19:00:00", string shownFrom = "2026-11-14", string? location = "Perlan") =>
        _stored = new Event { ID = EventId, Name = "Þorrablót", Date = DateTime.Parse(date), ShownFrom = DateTime.Parse(shownFrom), Location = location, InsertedBy = 1 };

    [Theory]
    // Its first day in the sidebar, once the daily job has run.
    [InlineData("2026-11-14T09:00:00")]
    [InlineData("2026-11-18T07:00:00")]
    [InlineData("2026-11-20T23:00:00")]
    public async Task Create_AlreadyShown_TellsEveryoneButTheCreator(string now)
    {
        await CreateInteractor(now).CreateEventAsync(Input(), UserId);

        var sent = Assert.Single(_sent);
        Assert.Equal(NotificationTypes.Event, sent.Type);
        Assert.Equal("Þorrablót · 20. nóvember kl. 19:00", sent.Title);
        Assert.Equal("/events/7", sent.Link);
        Assert.Null(sent.RecipientUserID);
        Assert.Equal(UserId, sent.ExcludedUserID);
        _queue.Verify(q => q.EnqueueAsync("id"), Times.Once);
    }

    [Theory]
    [InlineData("2026-11-01T12:00:00")]
    // The daily job announces it a moment later.
    [InlineData("2026-11-14T08:59:59")]
    // It is over.
    [InlineData("2026-11-21T00:00:00")]
    public async Task Create_NotShownYetOrOver_SendsNothing(string now)
    {
        await CreateInteractor(now).CreateEventAsync(Input(), UserId);

        Assert.Empty(_sent);
    }

    [Theory]
    [InlineData("2026-11-21T19:00:00", "Perlan", "Þorrablót · 21. nóvember kl. 19:00 · Perlan")]
    [InlineData("2026-11-20T20:30:00", "Perlan", "Þorrablót · 20. nóvember kl. 20:30 · Perlan")]
    [InlineData("2026-11-20T19:00:00", "Bláskógar 3", "Þorrablót · 20. nóvember kl. 19:00 · Bláskógar 3")]
    [InlineData("2026-11-20T00:00:00", "", "Þorrablót · 20. nóvember")]
    // Moved so far ahead that it leaves the sidebar.
    [InlineData("2027-01-15T19:00:00", "Perlan", "Þorrablót · 15. janúar kl. 19:00 · Perlan")]
    public async Task Update_AnnouncedEventMoves_TellsEveryoneButTheEditor(string date, string location, string expectedTitle)
    {
        StoreExisting();

        await CreateInteractor("2026-11-18T12:00:00").UpdateEventAsync(EventId, Input(date, location), UserId);

        var sent = Assert.Single(_sent);
        Assert.Equal(NotificationTypes.EventChanged, sent.Type);
        Assert.Equal(expectedTitle, sent.Title);
        Assert.Equal(UserId, sent.ExcludedUserID);
    }

    [Fact]
    public async Task Update_OtherChanges_SendNothing()
    {
        StoreExisting(location: null);
        var input = Input(location: "", name: "Nýtt nafn");
        input.Description = "Ný lýsing";
        input.Link = "/album/1";
        input.DaysShownBefore = 20;

        await CreateInteractor("2026-11-18T12:00:00").UpdateEventAsync(EventId, input, UserId);

        Assert.Empty(_sent);
    }

    [Fact]
    public async Task Update_NotAnnouncedYet_SendsNothing()
    {
        StoreExisting();

        await CreateInteractor("2026-11-01T12:00:00").UpdateEventAsync(EventId, Input("2026-11-21T19:00:00", "Annað"), UserId);

        Assert.Empty(_sent);
    }

    [Fact]
    public async Task Update_NowShownEarlier_AnnouncesIt()
    {
        StoreExisting();
        var input = Input();
        input.DaysShownBefore = 30;

        await CreateInteractor("2026-11-01T12:00:00").UpdateEventAsync(EventId, input, UserId);

        var sent = Assert.Single(_sent);
        Assert.Equal(NotificationTypes.Event, sent.Type);
        Assert.Equal(UserId, sent.ExcludedUserID);
        _queue.Verify(q => q.EnqueueAsync("id"), Times.Once);
    }

    [Theory]
    // The daily job announces it a moment later.
    [InlineData("2026-11-14T08:59:59.999", null)]
    [InlineData("2026-11-14T09:00:00", NotificationTypes.EventChanged)]
    public async Task Update_AroundTheJobsTime_IsEitherLeftToTheJobOrSentAsAChange(string now, string? expectedType)
    {
        StoreExisting();

        await CreateInteractor(now).UpdateEventAsync(EventId, Input(location: "Annað"), UserId);

        Assert.Equal(expectedType, _sent.SingleOrDefault()?.Type);
    }

    [Theory]
    [InlineData("2026-12-19T19:00:00", null)]
    [InlineData("2026-11-22T19:00:00", NotificationTypes.Event)]
    public async Task Update_EventCreatedInThePastByMistake_IsNotSentAsAChange(string date, string? expectedType)
    {
        StoreExisting(date: "2026-11-19T19:00:00", shownFrom: "2026-11-13");

        await CreateInteractor("2026-11-20T12:00:00").UpdateEventAsync(EventId, Input(date), UserId);

        Assert.Equal(expectedType, _sent.SingleOrDefault()?.Type);
    }

    [Fact]
    public async Task Update_UnknownEvent_SendsNothing()
    {
        _events.Setup(d => d.UpdateEvent(It.IsAny<Event>())).ReturnsAsync(false);

        Assert.Null(await CreateInteractor("2026-11-18T12:00:00").UpdateEventAsync(EventId, Input(), UserId));

        Assert.Empty(_sent);
    }

    [Fact]
    public async Task Create_ClockPassesTheJobsTimeWhileSaving_LeavesItToTheJob()
    {
        var timeProvider = new Mock<TimeProvider>();
        timeProvider.SetupSequence(t => t.GetUtcNow())
            .Returns(DateTimeOffset.Parse("2026-11-14T08:59:59.950Z"))
            .Returns(DateTimeOffset.Parse("2026-11-14T09:00:00.050Z"));
        var interactor = new EventInteractor(_events.Object, EventNotificationMocks.CreateInteractor(_notifications.Object, _queue.Object),
            Mock.Of<ILogger<EventInteractor>>(), timeProvider.Object);

        await interactor.CreateEventAsync(Input(), UserId);

        Assert.Empty(_sent);
        Assert.Equal(new DateTime(2026, 11, 14, 8, 59, 59), _stored!.Inserted);
    }

    [Fact]
    public async Task Update_EventThatIsOver_SendsNothing()
    {
        StoreExisting();

        await CreateInteractor("2026-11-25T12:00:00").UpdateEventAsync(EventId, Input(location: "Annað"), UserId);

        Assert.Empty(_sent);
    }

    [Fact]
    public async Task Create_FailingNotification_StillReturnsTheEvent()
    {
        _notifications.Setup(n => n.SaveAsync(It.IsAny<Notification>())).ThrowsAsync(new InvalidOperationException("Down"));

        var created = await CreateInteractor("2026-11-18T12:00:00").CreateEventAsync(Input(), UserId);

        Assert.Equal(EventId, created.ID);
    }

    [Fact]
    public async Task Create_HangingNotification_StillReturnsTheEvent()
    {
        _notifications.Setup(n => n.SaveAsync(It.IsAny<Notification>())).Returns(new TaskCompletionSource<Notification>().Task);

        var created = await CreateInteractor("2026-11-18T12:00:00", TimeSpan.FromMilliseconds(20)).CreateEventAsync(Input(), UserId)
            .WaitAsync(TimeSpan.FromSeconds(5));

        Assert.Equal(EventId, created.ID);
    }
}
