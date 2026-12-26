using Ez.Hress.Chat.Entities;
using Ez.Hress.Chat.UseCases;
using Ez.Hress.Events.Entities;
using Ez.Hress.Events.UseCases;
using Ez.Hress.Notifications.Entities;
using Ez.Hress.Notifications.UseCases;
using Ez.Hress.Shared.Entities;
using Ez.Hress.Shared.UseCases;
using Microsoft.Extensions.Logging;
using Moq;

namespace Ez.Hress.UnitTest.Events;

public class EventChatInteractorTests
{
    private const int EventId = 7;
    private const int UserId = 2630;
    private const int CategoryId = 500;
    private const int ThreadId = 1234;
    private const int MessageId = 99;
    private const int CreatorId = 10;
    private const string ChatKey = "event-chat-7";

    private readonly Mock<IEventDataAccess> _events = new();
    private readonly Mock<IEventChatDataAccess> _threads = new();
    private readonly Mock<IChatDataAccess> _chat = new();
    private readonly Mock<IImageInfoDataAccess> _images = new();
    private readonly Mock<IEventRsvpDataAccess> _rsvps = new();
    private readonly Mock<INotificationDataAccess> _notifications = new();
    private readonly Mock<INotificationSeenDataAccess> _seen = new();
    private readonly Mock<IPushQueue> _queue = new();

    // The members with an unopened notification, and what was sent.
    private readonly HashSet<int> _unopened = [];
    private readonly List<Notification> _sent = [];

    private readonly ChatMessage _stored = new()
    {
        ID = MessageId,
        ThreadID = ThreadId,
        UserID = UserId,
        Username = "kromby",
        AuthorImageID = 55,
        Text = "Hver &amp; hvar?",
        ImageID = 77,
        Inserted = new DateTime(2026, 12, 25, 20, 0, 0),
        Updated = new DateTime(2026, 12, 25, 21, 0, 0),
    };

    public EventChatInteractorTests()
    {
        _events.Setup(e => e.GetEvent(EventId)).ReturnsAsync(new Event { ID = EventId, Name = "Þorrablót", Date = new DateTime(2020, 1, 1), InsertedBy = CreatorId });
        _images.Setup(i => i.ImageExistsAsync(77)).ReturnsAsync(true);
        _chat.Setup(c => c.CreateThreadAsync(CategoryId, "Þorrablót", UserId, It.IsAny<DateTime>())).ReturnsAsync(ThreadId);
        _chat.Setup(c => c.AddMessageAsync(It.IsAny<int>(), UserId, It.IsAny<string>(), It.IsAny<int?>(), It.IsAny<DateTime>())).ReturnsAsync(MessageId);
        _chat.Setup(c => c.GetMessageAsync(MessageId)).ReturnsAsync(_stored);
        _chat.Setup(c => c.GetMessagesAsync(It.IsAny<int>())).ReturnsAsync(new List<ChatMessage> { _stored });

        _rsvps.Setup(r => r.GetRsvps(EventId)).ReturnsAsync(new List<EventRsvp>());
        _seen.Setup(s => s.TryAddUnopenedAsync(It.IsAny<int>(), ChatKey)).ReturnsAsync((int userId, string _) => _unopened.Add(userId));
        _seen.Setup(s => s.RemoveUnopenedAsync(It.IsAny<int>(), ChatKey)).Callback((int userId, string _) => _unopened.Remove(userId)).Returns(Task.CompletedTask);
        _notifications.Setup(n => n.SaveAsync(It.IsAny<Notification>())).ReturnsAsync((Notification n) =>
        {
            _sent.Add(n);
            n.ID = $"id-{n.RecipientUserID}";
            return n;
        });
    }

    private EventChatInteractor CreateInteractor(int categoryId = CategoryId, TimeSpan? notifyTimeout = null)
    {
        var images = new ImageInteractor(_images.Object, new List<IImageContentDataAccess>(), Mock.Of<ILogger<ImageInteractor>>());
        var chat = new ChatInteractor(_chat.Object, images, Mock.Of<ILogger<ChatInteractor>>());
        return new EventChatInteractor(_events.Object, _threads.Object, _rsvps.Object, chat,
            EventNotificationMocks.CreateInteractor(_notifications.Object, _queue.Object, _seen.Object), categoryId, Mock.Of<ILogger<EventChatInteractor>>(), notifyTimeout);
    }

    private void HasThread() => _threads.Setup(t => t.GetThreadId(EventId)).ReturnsAsync(ThreadId);

    private void VerifyNoThreadCreated() =>
        _chat.Verify(c => c.CreateThreadAsync(It.IsAny<int>(), It.IsAny<string>(), It.IsAny<int>(), It.IsAny<DateTime>()), Times.Never);

    private void VerifyPosted(int threadId, string html, int? imageId = null)
    {
        _chat.Verify(c => c.AddMessageAsync(threadId, UserId, html, imageId, It.IsAny<DateTime>()), Times.Once);
        _chat.Verify(c => c.AddMessageAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<string>(), It.IsAny<int?>(), It.IsAny<DateTime>()), Times.Once);
    }

    [Fact]
    public async Task Get_ReturnsTheMessages()
    {
        HasThread();
        _chat.Setup(c => c.GetMessagesAsync(ThreadId)).ReturnsAsync(new List<ChatMessage> { _stored });

        var message = Assert.Single(await CreateInteractor().GetMessagesAsync(EventId, UserId));

        Assert.Equal((MessageId, UserId, "kromby", (int?)55, "Hver & hvar?", (int?)77),
            (message.ID, message.UserID, message.Username, message.AuthorImageID, message.Text, message.ImageID));
        Assert.Equal(new DateTime(2026, 12, 25, 20, 0, 0), message.Created);
        Assert.Equal(new DateTime(2026, 12, 25, 21, 0, 0), message.Edited);
    }

    [Fact]
    public async Task Get_NobodyHasWritten_ReturnsNothing_AndCreatesNoThread()
    {
        Assert.Empty(await CreateInteractor().GetMessagesAsync(EventId, UserId));

        VerifyNoThreadCreated();
    }

    [Fact]
    public async Task UnknownEvent_Throws_AndChangesNothing()
    {
        var interactor = CreateInteractor();
        // Even if the row is there, as another type such as a quote.
        _threads.Setup(t => t.GetThreadId(8)).ReturnsAsync(ThreadId);

        await Assert.ThrowsAsync<KeyNotFoundException>(() => interactor.GetMessagesAsync(8, UserId));
        await Assert.ThrowsAsync<KeyNotFoundException>(() => interactor.PostMessageAsync(8, UserId, "Halló", null));
        await Assert.ThrowsAsync<KeyNotFoundException>(() => interactor.EditMessageAsync(8, MessageId, UserId, "Halló", null));
        await Assert.ThrowsAsync<KeyNotFoundException>(() => interactor.DeleteMessageAsync(8, MessageId, UserId));

        _chat.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task Post_FirstMessage_CreatesTheThread()
    {
        _threads.Setup(t => t.TrySetThreadId(EventId, ThreadId)).ReturnsAsync(true);

        // The event was in 2020: the chat stays open.
        var message = await CreateInteractor().PostMessageAsync(EventId, UserId, " Halló ", null);

        Assert.Equal(MessageId, message.ID);
        VerifyPosted(ThreadId, "Halló");
    }

    [Fact]
    public async Task Post_LaterMessage_UsesTheThread()
    {
        HasThread();

        await CreateInteractor().PostMessageAsync(EventId, UserId, "", 77);

        VerifyNoThreadCreated();
        VerifyPosted(ThreadId, "", 77);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Post_SomeoneElsePostsFirstAtTheSameTime_UsesTheirThread(bool cleanupFails)
    {
        if (cleanupFails)
            _chat.Setup(c => c.DeleteThreadAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<DateTime>())).ThrowsAsync(new TimeoutException());
        const int theirs = 1233;
        _threads.SetupSequence(t => t.GetThreadId(EventId)).ReturnsAsync((int?)null).ReturnsAsync(theirs);
        _threads.Setup(t => t.TrySetThreadId(EventId, ThreadId)).ReturnsAsync(false);

        await CreateInteractor().PostMessageAsync(EventId, UserId, "Halló", null);

        _chat.Verify(c => c.DeleteThreadAsync(ThreadId, UserId, It.IsAny<DateTime>()), Times.Once);
        VerifyPosted(theirs, "Halló");
    }

    [Theory]
    [InlineData(null, null)]
    [InlineData("  ", null)]
    [InlineData("Halló", 0)]
    [InlineData("Halló", 78)] // No such photo
    public async Task Post_InvalidMessage_Throws_AndCreatesNoThread(string? text, int? imageId)
    {
        await Assert.ThrowsAnyAsync<ArgumentException>(() => CreateInteractor().PostMessageAsync(EventId, UserId, text, imageId));

        VerifyNoThreadCreated();
    }

    [Fact]
    public async Task Post_TooLong_Throws_AndCreatesNoThread()
    {
        await Assert.ThrowsAsync<ArgumentException>(() => CreateInteractor().PostMessageAsync(EventId, UserId, new string('a', 2001), null));

        VerifyNoThreadCreated();
    }

    [Theory]
    [InlineData(0)] // The setting is missing
    [InlineData(501)] // Not a chat category
    public async Task Post_WrongCategorySetting_IsAServerError(int categoryId)
    {
        _chat.Setup(c => c.CreateThreadAsync(501, It.IsAny<string>(), It.IsAny<int>(), It.IsAny<DateTime>())).ThrowsAsync(new KeyNotFoundException());

        // Not a KeyNotFoundException, which would tell the user that the event doesn't exist.
        var exception = await Assert.ThrowsAsync<InvalidOperationException>(() => CreateInteractor(categoryId).PostMessageAsync(EventId, UserId, "Halló", null));

        Assert.Contains(EventChatInteractor.CategorySetting, exception.Message);
    }

    [Fact]
    public async Task EditAndDelete_OwnMessage_ChangesIt()
    {
        HasThread();
        _chat.Setup(c => c.UpdateMessageAsync(ThreadId, MessageId, UserId, "Nýtt", 77, It.IsAny<DateTime>())).ReturnsAsync(true);
        _chat.Setup(c => c.DeleteMessageAsync(ThreadId, MessageId, UserId, It.IsAny<DateTime>())).ReturnsAsync(true);
        var interactor = CreateInteractor();

        Assert.Equal(MessageId, (await interactor.EditMessageAsync(EventId, MessageId, UserId, "Nýtt", 77)).ID);
        await interactor.DeleteMessageAsync(EventId, MessageId, UserId);

        _chat.Verify(c => c.DeleteMessageAsync(ThreadId, MessageId, UserId, It.IsAny<DateTime>()), Times.Once);
    }

    [Fact]
    public async Task EditAndDelete_SomeoneElsesMessage_IsRefused()
    {
        HasThread();
        var interactor = CreateInteractor();

        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => interactor.EditMessageAsync(EventId, MessageId, 1, "Nýtt", null));
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => interactor.DeleteMessageAsync(EventId, MessageId, 1));
    }

    [Theory]
    [InlineData(null)] // Nobody has written about the event
    [InlineData(4321)] // The event has another thread
    public async Task EditAndDelete_MessageFromAnotherChat_IsNotFound(int? threadId)
    {
        _threads.Setup(t => t.GetThreadId(EventId)).ReturnsAsync(threadId);
        var interactor = CreateInteractor();

        await Assert.ThrowsAsync<KeyNotFoundException>(() => interactor.EditMessageAsync(EventId, MessageId, UserId, "Nýtt", null));
        await Assert.ThrowsAsync<KeyNotFoundException>(() => interactor.DeleteMessageAsync(EventId, MessageId, UserId));
    }

    private static EventRsvp Rsvp(int userId, string answer) => new() { User = new UserBasicEntity { ID = userId, Username = $"user{userId}" }, Answer = answer };

    private static ChatMessage MessageFrom(int userId) => new() { ID = userId, ThreadID = ThreadId, UserID = userId, Username = $"user{userId}", Text = "Halló" };

    private IEnumerable<int?> SentTo => _sent.Select(n => n.RecipientUserID).Order();

    [Fact]
    public async Task Post_NotifiesTheCreator_ThoseComing_AndThoseWhoHaveWritten_OnceEach()
    {
        HasThread();
        _rsvps.Setup(r => r.GetRsvps(EventId)).ReturnsAsync(new List<EventRsvp>
        {
            Rsvp(11, RsvpAnswers.Yes), Rsvp(12, RsvpAnswers.Maybe), Rsvp(13, RsvpAnswers.No), Rsvp(14, RsvpAnswers.No), Rsvp(UserId, RsvpAnswers.Yes), Rsvp(CreatorId, RsvpAnswers.Yes),
        });
        // 14 isn't coming, but has written.
        _chat.Setup(c => c.GetMessagesAsync(ThreadId)).ReturnsAsync(new List<ChatMessage> { MessageFrom(11), MessageFrom(14), MessageFrom(15), MessageFrom(15), _stored });

        await CreateInteractor().PostMessageAsync(EventId, UserId, "Hver & hvar?", null);

        Assert.Equal(new int?[] { CreatorId, 11, 12, 14, 15 }, SentTo);
        Assert.All(_sent, n => Assert.Equal((NotificationTypes.EventChat, "kromby um Þorrablót: Hver & hvar?", "/events/7"), (n.Type, n.Title, n.Link)));
        _queue.Verify(q => q.EnqueueAsync(It.IsAny<string>()), Times.Exactly(5));
        _queue.Verify(q => q.EnqueueAsync("id-15"), Times.Once);
    }

    [Theory]
    [InlineData(UserId)] // The writer created the event
    [InlineData(-1)] // It isn't known who did
    public async Task Post_NobodyElseIsInvolved_NotifiesNobody(int creatorId)
    {
        HasThread();
        _events.Setup(e => e.GetEvent(EventId)).ReturnsAsync(new Event { ID = EventId, Name = "Þorrablót", InsertedBy = creatorId });

        await CreateInteractor().PostMessageAsync(EventId, UserId, "Halló", null);

        Assert.Empty(_sent);
        _seen.Verify(s => s.TryAddUnopenedAsync(It.IsAny<int>(), It.IsAny<string>()), Times.Never);
    }

    [Fact]
    public async Task Post_OnlyAPhoto_SaysSo()
    {
        HasThread();
        _stored.Text = "";

        await CreateInteractor().PostMessageAsync(EventId, UserId, null, 77);

        Assert.Equal("kromby um Þorrablót: 📷 mynd", Assert.Single(_sent).Title);
    }

    [Fact]
    public async Task Post_NotifiesOnce_UntilTheMemberOpensTheEvent()
    {
        HasThread();
        var interactor = CreateInteractor();

        await interactor.PostMessageAsync(EventId, UserId, "Eitt", null);
        await interactor.PostMessageAsync(EventId, UserId, "Tvö", null);
        // Someone else opening it makes no difference.
        await interactor.GetMessagesAsync(EventId, 99);
        await interactor.PostMessageAsync(EventId, UserId, "Þrjú", null);
        Assert.Equal(new int?[] { CreatorId }, SentTo);

        await interactor.GetMessagesAsync(EventId, CreatorId);
        await interactor.PostMessageAsync(EventId, UserId, "Fjögur", null);
        Assert.Equal(new int?[] { CreatorId, CreatorId }, SentTo);
    }

    [Fact]
    public async Task Get_MessagePostedWhileReading_StillNotifies()
    {
        HasThread();
        _unopened.Add(CreatorId);
        var wasUnopened = true;
        _chat.Setup(c => c.GetMessagesAsync(ThreadId)).Callback(() => wasUnopened = _unopened.Contains(CreatorId)).ReturnsAsync(new List<ChatMessage>());

        await CreateInteractor().GetMessagesAsync(EventId, CreatorId);

        Assert.False(wasUnopened);
    }

    [Fact]
    public async Task Post_NotificationFails_MessageIsPosted_AndTheNextOneNotifies()
    {
        HasThread();
        _queue.SetupSequence(q => q.EnqueueAsync(It.IsAny<string>())).ThrowsAsync(new InvalidOperationException("storage")).Returns(Task.CompletedTask);
        var interactor = CreateInteractor();

        Assert.Equal(MessageId, (await interactor.PostMessageAsync(EventId, UserId, "Eitt", null)).ID);
        await interactor.PostMessageAsync(EventId, UserId, "Tvö", null);

        Assert.Equal(2, _sent.Count);
        Assert.Contains(CreatorId, _unopened);
    }

    [Fact]
    public async Task Post_OneRecipientFails_TheOthersAreNotified()
    {
        HasThread();
        _rsvps.Setup(r => r.GetRsvps(EventId)).ReturnsAsync(new List<EventRsvp> { Rsvp(11, RsvpAnswers.Yes) });
        _seen.Setup(s => s.TryAddUnopenedAsync(11, ChatKey)).ThrowsAsync(new InvalidOperationException("storage"));

        await CreateInteractor().PostMessageAsync(EventId, UserId, "Halló", null);

        Assert.Equal(new int?[] { CreatorId }, SentTo);
        // It wasn't added by this message, so it isn't removed.
        _seen.Verify(s => s.RemoveUnopenedAsync(It.IsAny<int>(), It.IsAny<string>()), Times.Never);
    }

    [Fact]
    public async Task NotificationStorageIsSlowOrDown_TheChatStillWorks()
    {
        HasThread();
        _rsvps.Setup(r => r.GetRsvps(EventId)).ThrowsAsync(new InvalidOperationException("database"));
        _seen.Setup(s => s.RemoveUnopenedAsync(It.IsAny<int>(), It.IsAny<string>())).Returns(new TaskCompletionSource().Task);
        var interactor = CreateInteractor(notifyTimeout: TimeSpan.FromMilliseconds(20));

        Assert.Equal(MessageId, (await interactor.PostMessageAsync(EventId, UserId, "Halló", null)).ID);
        Assert.Single(await interactor.GetMessagesAsync(EventId, UserId));
        Assert.Empty(_sent);
    }

    [Fact]
    public async Task EditAndDelete_NotifyNobody()
    {
        HasThread();
        _chat.Setup(c => c.UpdateMessageAsync(ThreadId, MessageId, UserId, "Nýtt", null, It.IsAny<DateTime>())).ReturnsAsync(true);
        _chat.Setup(c => c.DeleteMessageAsync(ThreadId, MessageId, UserId, It.IsAny<DateTime>())).ReturnsAsync(true);
        var interactor = CreateInteractor();

        await interactor.EditMessageAsync(EventId, MessageId, UserId, "Nýtt", null);
        await interactor.DeleteMessageAsync(EventId, MessageId, UserId);

        Assert.Empty(_sent);
    }
}
