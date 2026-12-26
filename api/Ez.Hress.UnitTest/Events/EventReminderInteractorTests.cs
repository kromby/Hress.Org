using Ez.Hress.Events.Entities;
using Ez.Hress.Events.UseCases;
using Ez.Hress.Notifications.Entities;
using Ez.Hress.Notifications.UseCases;
using Ez.Hress.Shared.Entities;
using Microsoft.Extensions.Logging;
using Moq;

namespace Ez.Hress.UnitTest.Events;

public class EventReminderInteractorTests
{
    private static readonly DateTime Now = new(2026, 11, 20, 9, 0, 1, DateTimeKind.Utc);
    private static readonly DateTime JobTime = new(2026, 11, 20, 9, 0, 0, DateTimeKind.Utc);

    private readonly Mock<IEventDataAccess> _events = new();
    private readonly Mock<IEventRsvpDataAccess> _rsvps = new();
    private readonly Mock<IEventConnectionDataAccess> _connections = new();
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
            n.ID = $"id-{n.Key}";
            return n;
        });
        _sut = new EventReminderInteractor(_events.Object, _rsvps.Object, _connections.Object, EventNotificationMocks.CreateInteractor(notifications.Object, _queue.Object),
            Mock.Of<ILogger<EventReminderInteractor>>());
        _rsvps.Setup(r => r.GetRsvps(It.IsAny<int>())).ReturnsAsync([]);
        SetAnswers(1, (8, RsvpAnswers.Yes));
        SetAnswers(3, (9, RsvpAnswers.Yes));
        // The regulars at Hardhead: from six months ago until midnight.
        _connections.Setup(c => c.GetHardheadAttendeeIds(new DateTime(2026, 5, 20), new DateTime(2026, 11, 20))).ReturnsAsync([8, 9, 11]);
    }

    private void SetAnswers(int eventId, params (int UserId, string Answer)[] answers) =>
        _rsvps.Setup(r => r.GetRsvps(eventId)).ReturnsAsync(
            answers.Select(a => new EventRsvp { User = new UserBasicEntity { ID = a.UserId }, Answer = a.Answer }).ToList());

    private void SetEvents(params Event[] events) => _events.Setup(e => e.GetEventsToNotify(Now.Date)).ReturnsAsync(events);

    private static Event Today(int id = 1, string? location = "Bláskógar 3", int hour = 19) =>
        new() { ID = id, Name = "Þorrablót", Date = Now.Date.AddHours(hour), Location = location, InsertedBy = 5, ShownFrom = Now.Date.AddDays(-6) };

    private static Event FirstShownToday(int id = 2, DateTime? inserted = null) =>
        new() { ID = id, Name = "Árshátíð", Date = Now.Date.AddDays(6), InsertedBy = 5, ShownFrom = Now.Date, Inserted = inserted ?? Now.AddDays(-3) };

    [Theory]
    [InlineData("Bláskógar 3", 19, "Þorrablót er í dag kl. 19:00 · Bláskógar 3")]
    [InlineData(null, 0, "Þorrablót er í dag")]
    public async Task EventToday_RemindsThoseComing(string? location, int hour, string expectedTitle)
    {
        SetEvents(Today(location: location, hour: hour));

        Assert.Equal(1, await _sut.NotifyAsync(Now));

        var sent = Assert.Single(_sent);
        Assert.Equal(NotificationTypes.EventToday, sent.Type);
        Assert.Equal(expectedTitle, sent.Title);
        Assert.Equal("/events/1", sent.Link);
        Assert.Equal(8, sent.RecipientUserID);
        Assert.Equal(JobTime, sent.Created);
        Assert.Equal(DateTimeKind.Utc, sent.Created.Kind);
        // Part of the table's row key, where / isn't allowed.
        Assert.Equal("event-today-1", sent.Key);
        _queue.Verify(q => q.EnqueueAsync("id-event-today-1"), Times.Once);
    }

    [Fact]
    public async Task EventToday_RemindsYesAndMaybe_ButNotNo()
    {
        SetAnswers(1, (8, RsvpAnswers.Yes), (9, RsvpAnswers.No), (10, RsvpAnswers.Maybe));
        SetEvents(Today());

        Assert.Equal(2, await _sut.NotifyAsync(Now));

        Assert.Equal(new int?[] { 8, 10 }, _sent.Select(n => n.RecipientUserID));
    }

    [Fact]
    public async Task EventToday_NobodyAnswered_RemindsNobody()
    {
        SetAnswers(1);
        SetEvents(Today());

        Assert.Equal(0, await _sut.NotifyAsync(Now));
    }

    [Fact]
    public async Task HardheadToday_AlsoRemindsTheRegulars_ExceptThoseWhoSaidNo()
    {
        SetAnswers(1, (8, RsvpAnswers.Yes), (9, RsvpAnswers.No), (10, RsvpAnswers.Maybe));
        var night = Today();
        night.ConnectedTo = new EventConnection { Type = ConnectionTypes.Hardhead, ID = 123 };
        SetEvents(night);

        Assert.Equal(3, await _sut.NotifyAsync(Now));

        Assert.Equal(new int?[] { 8, 10, 11 }, _sent.Select(n => n.RecipientUserID).Order());
    }

    [Fact]
    public async Task DinnerPartyToday_RemindsOnlyThoseComing()
    {
        var party = Today();
        party.ConnectedTo = new EventConnection { Type = ConnectionTypes.DinnerParty, ID = 456 };
        SetEvents(party);

        await _sut.NotifyAsync(Now);

        Assert.Equal(8, Assert.Single(_sent).RecipientUserID);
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
        Assert.Equal("event-2", sent.Key);
    }

    [Fact]
    public async Task SavedAfterTheJobsTime_IsNotSentAgainByALateRun()
    {
        var createdToday = Today();
        createdToday.Inserted = JobTime;
        var movedToToday = FirstShownToday(id: 3);
        movedToToday.ShownFromSaved = JobTime;
        SetEvents(createdToday, FirstShownToday(inserted: JobTime), movedToToday);

        Assert.Equal(0, await _sut.NotifyAsync(Now.AddHours(1)));
    }

    [Fact]
    public async Task SavedEarlierTheSameMorning_IsSent()
    {
        var justBefore = JobTime.AddSeconds(-1);
        var createdToday = Today();
        createdToday.Inserted = justBefore;
        var movedToToday = FirstShownToday(id: 3);
        movedToToday.ShownFromSaved = justBefore;
        SetEvents(createdToday, FirstShownToday(inserted: justBefore), movedToToday);

        Assert.Equal(3, await _sut.NotifyAsync(Now));
    }

    [Fact]
    public async Task EventFirstShownOnAnotherDay_IsNotAnnounced()
    {
        var entity = FirstShownToday();
        entity.ShownFrom = Now.Date.AddDays(-1);
        SetEvents(entity);

        Assert.Equal(0, await _sut.NotifyAsync(Now));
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
