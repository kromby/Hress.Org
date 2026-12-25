using Ez.Hress.Chat.Entities;
using Ez.Hress.Chat.UseCases;
using Ez.Hress.Events.Entities;
using Ez.Hress.Events.UseCases;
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

    private readonly Mock<IEventDataAccess> _events = new();
    private readonly Mock<IEventChatDataAccess> _threads = new();
    private readonly Mock<IChatDataAccess> _chat = new();
    private readonly Mock<IImageInfoDataAccess> _images = new();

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
        _events.Setup(e => e.GetEvent(EventId)).ReturnsAsync(new Event { ID = EventId, Name = "Þorrablót", Date = new DateTime(2020, 1, 1) });
        _images.Setup(i => i.ImageExistsAsync(77)).ReturnsAsync(true);
        _chat.Setup(c => c.CreateThreadAsync(CategoryId, "Þorrablót", UserId, It.IsAny<DateTime>())).ReturnsAsync(ThreadId);
        _chat.Setup(c => c.AddMessageAsync(It.IsAny<int>(), UserId, It.IsAny<string>(), It.IsAny<int?>(), It.IsAny<DateTime>())).ReturnsAsync(MessageId);
        _chat.Setup(c => c.GetMessageAsync(MessageId)).ReturnsAsync(_stored);
    }

    private EventChatInteractor CreateInteractor(int categoryId = CategoryId)
    {
        var images = new ImageInteractor(_images.Object, new List<IImageContentDataAccess>(), Mock.Of<ILogger<ImageInteractor>>());
        var chat = new ChatInteractor(_chat.Object, images, Mock.Of<ILogger<ChatInteractor>>());
        return new EventChatInteractor(_events.Object, _threads.Object, chat, categoryId, Mock.Of<ILogger<EventChatInteractor>>());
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

        var message = Assert.Single(await CreateInteractor().GetMessagesAsync(EventId));

        Assert.Equal((MessageId, UserId, "kromby", (int?)55, "Hver & hvar?", (int?)77),
            (message.ID, message.UserID, message.Username, message.AuthorImageID, message.Text, message.ImageID));
        Assert.Equal(new DateTime(2026, 12, 25, 20, 0, 0), message.Created);
        Assert.Equal(new DateTime(2026, 12, 25, 21, 0, 0), message.Edited);
    }

    [Fact]
    public async Task Get_NobodyHasWritten_ReturnsNothing_AndCreatesNoThread()
    {
        Assert.Empty(await CreateInteractor().GetMessagesAsync(EventId));

        VerifyNoThreadCreated();
    }

    [Fact]
    public async Task UnknownEvent_Throws_AndChangesNothing()
    {
        var interactor = CreateInteractor();
        // Even if the row is there, as another type such as a quote.
        _threads.Setup(t => t.GetThreadId(8)).ReturnsAsync(ThreadId);

        await Assert.ThrowsAsync<KeyNotFoundException>(() => interactor.GetMessagesAsync(8));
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
}
