using Ez.Hress.Events.Entities;
using Ez.Hress.Events.UseCases;
using Ez.Hress.Notifications.Entities;
using Ez.Hress.Notifications.UseCases;
using Microsoft.Extensions.Logging;
using Moq;

namespace Ez.Hress.UnitTest.Events;

public class EventReminderInteractorTests
{
    private static readonly DateTime Now = new(2026, 11, 20, 9, 0, 1, DateTimeKind.Utc);
    private static readonly DateTime JobTime = new(2026, 11, 20, 9, 0, 0, DateTimeKind.Utc);

    private readonly Mock<IEventDataAccess> _events = new();
    private readonly Mock<IPushQueue> _queue = new();
    private readonly List<Notification> _sent = [];
    private readonly EventReminderInteractor _sut;

    public EventReminderInteractorTests()
    {
        var notifications = new Mock<INotificationDataAccess>();
        // Like the table: the same recipient, time and key can only be saved once.
        notifications.Setup(n => n.SaveIfNewAsync(It.IsAny<Notification>())).ReturnsAsync((Notification n) =>
        {
            if (_sent.Any(s => (s.RecipientUserID, s.Created, s.Key) == (n.RecipientUserID, n.Created, n.Key)))
                return null;
            _sent.Add(n);
            return n;
        });
        _sut = new EventReminderInteractor(_events.Object, EventNotificationMocks.CreateInteractor(notifications.Object, _queue.Object),
            Mock.Of<ILogger<EventReminderInteractor>>());
    }

    private void SetEvents(params Event[] events) => _events.Setup(e => e.GetEventsToNotify(Now.Date)).ReturnsAsync(events);

    private static Event Today(int id = 1, string? location = "Bláskógar 3", int hour = 19) =>
        new() { ID = id, Name = "Þorrablót", Date = Now.Date.AddHours(hour), Location = location, InsertedBy = 5, ShownFrom = Now.Date.AddDays(-6) };

    private static Event FirstShownToday(int id = 2, DateTime? inserted = null) =>
        new() { ID = id, Name = "Árshátíð", Date = Now.Date.AddDays(6), InsertedBy = 5, ShownFrom = Now.Date, Inserted = inserted ?? Now.AddDays(-3) };

    [Theory]
    [InlineData("Bláskógar 3", 19, "Þorrablót er í dag kl. 19:00 · Bláskógar 3")]
    [InlineData(null, 0, "Þorrablót er í dag")]
    public async Task EventToday_RemindsEveryone(string? location, int hour, string expectedTitle)
    {
        SetEvents(Today(location: location, hour: hour));

        Assert.Equal(1, await _sut.NotifyAsync(Now));

        var sent = Assert.Single(_sent);
        Assert.Equal(NotificationTypes.EventToday, sent.Type);
        Assert.Equal(expectedTitle, sent.Title);
        Assert.Equal("/events/1", sent.Link);
        Assert.Null(sent.RecipientUserID);
        Assert.Null(sent.ExcludedUserID);
        Assert.Equal(JobTime, sent.Created);
    }

    [Fact]
    public async Task EventFirstShownToday_IsAnnouncedToEveryoneButTheCreator()
    {
        SetEvents(FirstShownToday());

        await _sut.NotifyAsync(Now);

        var sent = Assert.Single(_sent);
        Assert.Equal(NotificationTypes.Event, sent.Type);
        Assert.Equal("Árshátíð · 26. nóvember", sent.Title);
        Assert.Equal(5, sent.ExcludedUserID);
    }

    [Fact]
    public async Task EventCreatedAfterTheJobsTime_IsNotAnnouncedAgainByALateRun()
    {
        SetEvents(FirstShownToday(inserted: JobTime));

        Assert.Equal(0, await _sut.NotifyAsync(Now.AddHours(1)));
    }

    [Fact]
    public async Task SecondRun_SendsNothingNew()
    {
        SetEvents(Today(), Today(id: 3), FirstShownToday());

        Assert.Equal(3, await _sut.NotifyAsync(Now));
        Assert.Equal(0, await _sut.NotifyAsync(Now.AddMinutes(10)));

        _queue.Verify(q => q.EnqueueAsync(It.IsAny<string>()), Times.Exactly(3));
    }

    [Fact]
    public async Task NoEvents_SendsNothing()
    {
        SetEvents();

        Assert.Equal(0, await _sut.NotifyAsync(Now));
    }
}
