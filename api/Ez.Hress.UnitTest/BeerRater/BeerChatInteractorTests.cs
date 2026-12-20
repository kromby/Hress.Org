using Ez.Hress.BeerRater.DataAccess;
using Ez.Hress.BeerRater.Entities;
using Ez.Hress.BeerRater.UseCases;
using Ez.Hress.Chat.UseCases;
using Ez.Hress.Notifications.Entities;
using Ez.Hress.Notifications.UseCases;
using Ez.Hress.Shared.UseCases;
using Microsoft.Extensions.Logging;
using Moq;
using HressChat = Ez.Hress.Chat.Entities;

namespace Ez.Hress.UnitTest.BeerRater;

public class BeerChatInteractorTests
{
    private const string SeasonID = "jolabjor-2026";
    private const string BeerID = "b1";
    private const int ThreadID = 1234;
    private const int CategoryID = 77;
    private const int UserID = 7;

    private readonly Mock<IBeerDataAccess> _beerMock;
    private readonly Mock<IBeerSeasonDataAccess> _seasonMock;
    private readonly Mock<IBeerChatThreadDataAccess> _threadMock;
    private readonly Mock<IBeerChatDataAccess> _chatMock;
    private readonly Mock<IBeerRatingDataAccess> _ratingMock = new();
    private readonly Mock<INotificationDataAccess> _notifications = new();
    private readonly Mock<IPushQueue> _queue = new();
    private readonly List<Notification> _saved = new();
    private readonly Mock<IImageInfoDataAccess> _imageInfo = new();

    private ImageInteractor Images() => new(_imageInfo.Object, new List<IImageContentDataAccess>(), Mock.Of<ILogger<ImageInteractor>>());

    public BeerChatInteractorTests()
    {
        _beerMock = new Mock<IBeerDataAccess>();
        _seasonMock = new Mock<IBeerSeasonDataAccess>();
        _threadMock = new Mock<IBeerChatThreadDataAccess>();
        _chatMock = new Mock<IBeerChatDataAccess>();

        // Nobody else is active unless a test says so.
        _ratingMock.Setup(d => d.GetRatingsAsync(It.IsAny<string>())).ReturnsAsync(new List<Rating>());
        _chatMock.Setup(d => d.GetPosterIDsAsync(It.IsAny<DateTime>())).ReturnsAsync(new List<int>());
        _notifications.Setup(n => n.SaveAsync(It.IsAny<Notification>()))
            .Callback<Notification>(n => { lock (_saved) _saved.Add(n); })
            .ReturnsAsync((Notification n) => { n.ID = $"id-{n.RecipientUserID}"; return n; });

        _seasonMock.Setup(d => d.GetSeasonsAsync()).ReturnsAsync(new List<Season>
        {
            new() { ID = SeasonID, Name = "Jólabjór 2026", StartDate = new DateTime(2026, 11, 1, 0, 0, 0, DateTimeKind.Utc) }
        });
        _seasonMock.Setup(d => d.GetSeasonBeerIDsAsync(SeasonID)).ReturnsAsync(new List<string> { BeerID });
        _beerMock.Setup(d => d.GetBeersAsync()).ReturnsAsync(new List<Beer>
        {
            new() { ID = BeerID, Name = "Tuborg Lille Jul" },
            new() { ID = "old", Name = "Not this season" }
        });
    }

    private BeerChatInteractor Arrange(TimeSpan? notifyTimeout = null)
    {
        var seasonInteractor = new SeasonInteractor(_seasonMock.Object, Mock.Of<IBeerSeasonTypeDataAccess>(), new Mock<ILogger<SeasonInteractor>>().Object);
        var beerInteractor = new BeerInteractor(_beerMock.Object, _seasonMock.Object, seasonInteractor, new Mock<ILogger<BeerInteractor>>().Object);
        var activityInteractor = new BeerActivityInteractor(_beerMock.Object, _seasonMock.Object, _ratingMock.Object, _chatMock.Object, new Mock<ILogger<BeerActivityInteractor>>().Object);
        var notificationInteractor = new NotificationInteractor(_notifications.Object, Mock.Of<INotificationSeenDataAccess>(),
            Mock.Of<IPushSubscriptionDataAccess>(), _queue.Object, Mock.Of<ILogger<NotificationInteractor>>());
        return new BeerChatInteractor(_threadMock.Object, _chatMock.Object, beerInteractor, seasonInteractor, activityInteractor, notificationInteractor,
            new Mock<ILogger<BeerChatInteractor>>().Object, notifyTimeout);
    }

    // Users 7 (the commenter), 8 and 9 posted recently, and user 10 rated a beer recently.
    private void ArrangeActiveMembers()
    {
        _threadMock.Setup(d => d.GetThreadIDAsync(SeasonID, BeerID)).ReturnsAsync(ThreadID);
        _chatMock.Setup(d => d.GetPosterIDsAsync(It.IsAny<DateTime>())).ReturnsAsync(new List<int> { UserID, 8, 9 });
        _ratingMock.Setup(d => d.GetRatingsAsync(SeasonID)).ReturnsAsync(new List<Rating>
        {
            new() { SeasonID = SeasonID, BeerID = BeerID, UserID = 10, Stars = 4, Created = DateTime.UtcNow.AddDays(-1), Updated = DateTime.UtcNow.AddDays(-1) }
        });
        _chatMock.Setup(d => d.PostMessageAsync(ThreadID, UserID, It.IsAny<string>(), It.IsAny<int?>()))
            .ReturnsAsync((int _, int _, string text, int? _) => new ChatMessage { ID = 9, UserID = UserID, Username = "kromby", Text = text });
    }

    [Fact]
    public async Task GetMessages_NoThread_ReturnsEmpty()
    {
        // ARRANGE
        _threadMock.Setup(d => d.GetThreadIDAsync(SeasonID, BeerID)).ReturnsAsync((int?)null);
        var interactor = Arrange();

        // ACT
        var result = await interactor.GetMessagesAsync(SeasonID, BeerID);

        // ASSERT
        Assert.Empty(result);
        _chatMock.Verify(d => d.GetMessagesAsync(It.IsAny<int>()), Times.Never);
    }

    [Fact]
    public async Task GetMessages_Thread_ReturnsThreadMessages()
    {
        // ARRANGE
        _threadMock.Setup(d => d.GetThreadIDAsync(SeasonID, BeerID)).ReturnsAsync(ThreadID);
        _chatMock.Setup(d => d.GetMessagesAsync(ThreadID)).ReturnsAsync(new List<ChatMessage>
        {
            new() { ID = 1, UserID = 7, Text = "Góður" },
            new() { ID = 2, UserID = 8, Text = "Of sætur" },
        });
        var interactor = Arrange();

        // ACT
        var result = await interactor.GetMessagesAsync(SeasonID, BeerID);

        // ASSERT
        Assert.Equal(new[] { 1, 2 }, result.Select(m => m.ID));
    }

    [Fact]
    public async Task GetMessages_ClosedSeason_StillReturnsMessages()
    {
        // ARRANGE
        _seasonMock.Setup(d => d.GetSeasonsAsync()).ReturnsAsync(new List<Season>
        {
            new() { ID = SeasonID, StartDate = new DateTime(2025, 11, 1, 0, 0, 0, DateTimeKind.Utc), EndDate = new DateTime(2026, 1, 6, 0, 0, 0, DateTimeKind.Utc) }
        });
        _threadMock.Setup(d => d.GetThreadIDAsync(SeasonID, BeerID)).ReturnsAsync(ThreadID);
        _chatMock.Setup(d => d.GetMessagesAsync(ThreadID)).ReturnsAsync(new List<ChatMessage> { new() { ID = 1 } });
        var interactor = Arrange();

        // ACT
        var result = await interactor.GetMessagesAsync(SeasonID, BeerID);

        // ASSERT
        Assert.Single(result);
    }

    [Fact]
    public async Task GetMessages_BeerNotInSeason_ThrowsKeyNotFound()
    {
        // ARRANGE
        var interactor = Arrange();

        // ACT & ASSERT
        await Assert.ThrowsAsync<KeyNotFoundException>(() => interactor.GetMessagesAsync(SeasonID, "old"));
        _threadMock.Verify(d => d.GetThreadIDAsync(It.IsAny<string>(), It.IsAny<string>()), Times.Never);
    }

    [Fact]
    public async Task GetMessages_UnknownSeason_ThrowsKeyNotFound()
    {
        // ARRANGE
        var interactor = Arrange();

        // ACT & ASSERT
        await Assert.ThrowsAsync<KeyNotFoundException>(() => interactor.GetMessagesAsync("nope", BeerID));
    }

    [Fact]
    public async Task GetLatestMessage_NoThreads_ReturnsNull()
    {
        // ARRANGE
        _threadMock.Setup(d => d.GetThreadIDsAsync(SeasonID)).ReturnsAsync(new Dictionary<string, int>());
        var interactor = Arrange();

        // ACT
        var result = await interactor.GetLatestMessageAsync(SeasonID);

        // ASSERT
        Assert.Null(result);
        _chatMock.Verify(d => d.GetLatestMessageAsync(It.IsAny<IReadOnlyCollection<int>>()), Times.Never);
    }

    [Fact]
    public async Task GetLatestMessage_NoMessages_ReturnsNull()
    {
        // ARRANGE
        _threadMock.Setup(d => d.GetThreadIDsAsync(SeasonID)).ReturnsAsync(new Dictionary<string, int> { [BeerID] = ThreadID });
        _chatMock.Setup(d => d.GetLatestMessageAsync(It.IsAny<IReadOnlyCollection<int>>())).ReturnsAsync(((int, ChatMessage)?)null);
        var interactor = Arrange();

        // ACT
        var result = await interactor.GetLatestMessageAsync(SeasonID);

        // ASSERT
        Assert.Null(result);
    }

    [Fact]
    public async Task GetLatestMessage_ReturnsMessageWithItsBeer()
    {
        // ARRANGE
        const string otherBeerID = "b2";
        const int otherThreadID = 5678;
        _seasonMock.Setup(d => d.GetSeasonBeerIDsAsync(SeasonID)).ReturnsAsync(new List<string> { BeerID, otherBeerID });
        _beerMock.Setup(d => d.GetBeersAsync()).ReturnsAsync(new List<Beer>
        {
            new() { ID = BeerID, Name = "Tuborg Lille Jul" },
            new() { ID = otherBeerID, Name = "Jóla Kaldi" },
        });
        _threadMock.Setup(d => d.GetThreadIDsAsync(SeasonID)).ReturnsAsync(new Dictionary<string, int> { [BeerID] = ThreadID, [otherBeerID] = otherThreadID });
        _chatMock.Setup(d => d.GetLatestMessageAsync(It.IsAny<IReadOnlyCollection<int>>()))
            .ReturnsAsync((otherThreadID, new ChatMessage { ID = 9, UserID = 8, Text = "Bestur" }));
        var interactor = Arrange();

        // ACT
        var result = await interactor.GetLatestMessageAsync(SeasonID);

        // ASSERT
        Assert.NotNull(result);
        Assert.Equal(otherBeerID, result.Beer.ID);
        Assert.Equal("Jóla Kaldi", result.Beer.Name);
        Assert.Equal(9, result.Message.ID);
        _chatMock.Verify(d => d.GetLatestMessageAsync(It.Is<IReadOnlyCollection<int>>(ids => ids.OrderBy(id => id).SequenceEqual(new[] { ThreadID, otherThreadID }))), Times.Once);
    }

    [Fact]
    public async Task GetLatestMessage_SkipsThreadsOfBeersNoLongerInSeason()
    {
        // ARRANGE - "old" has a thread from when it was in the season.
        const int oldThreadID = 5678;
        _threadMock.Setup(d => d.GetThreadIDsAsync(SeasonID)).ReturnsAsync(new Dictionary<string, int> { [BeerID] = ThreadID, ["old"] = oldThreadID });
        _chatMock.Setup(d => d.GetLatestMessageAsync(It.IsAny<IReadOnlyCollection<int>>()))
            .ReturnsAsync((ThreadID, new ChatMessage { ID = 9 }));
        var interactor = Arrange();

        // ACT
        var result = await interactor.GetLatestMessageAsync(SeasonID);

        // ASSERT
        Assert.NotNull(result);
        Assert.Equal(BeerID, result.Beer.ID);
        _chatMock.Verify(d => d.GetLatestMessageAsync(It.Is<IReadOnlyCollection<int>>(ids => ids.SequenceEqual(new[] { ThreadID }))), Times.Once);
    }

    [Fact]
    public async Task GetLatestMessage_OnlyRemovedBeersHaveThreads_ReturnsNull()
    {
        // ARRANGE
        _threadMock.Setup(d => d.GetThreadIDsAsync(SeasonID)).ReturnsAsync(new Dictionary<string, int> { ["old"] = ThreadID });
        var interactor = Arrange();

        // ACT
        var result = await interactor.GetLatestMessageAsync(SeasonID);

        // ASSERT
        Assert.Null(result);
        _chatMock.Verify(d => d.GetLatestMessageAsync(It.IsAny<IReadOnlyCollection<int>>()), Times.Never);
    }

    [Fact]
    public async Task GetLatestMessage_UnknownSeason_ThrowsKeyNotFound()
    {
        // ARRANGE
        var interactor = Arrange();

        // ACT & ASSERT
        await Assert.ThrowsAsync<KeyNotFoundException>(() => interactor.GetLatestMessageAsync("nope"));
        _chatMock.Verify(d => d.GetLatestMessageAsync(It.IsAny<IReadOnlyCollection<int>>()), Times.Never);
    }

    [Fact]
    public async Task HressChatAccess_GetLatestMessage_MapsMessageWithThread()
    {
        // ARRANGE
        var inserted = new DateTime(2026, 11, 4, 20, 15, 0, DateTimeKind.Utc);
        var chatData = new Mock<IChatDataAccess>();
        chatData.Setup(d => d.GetLatestMessageAsync(It.IsAny<IReadOnlyCollection<int>>()))
            .ReturnsAsync(new HressChat.ChatMessage { ID = 5, ThreadID = ThreadID, UserID = 7, Username = "kromby", Text = "Góður<br />bjór", ImageID = 55, Inserted = inserted });
        var chatInteractor = new ChatInteractor(chatData.Object, Images(), new Mock<ILogger<ChatInteractor>>().Object);
        var access = new HressChatAccess(chatInteractor, Images(), CategoryID, new Mock<ILogger<HressChatAccess>>().Object);

        // ACT
        var result = await access.GetLatestMessageAsync(new[] { ThreadID });

        // ASSERT
        Assert.NotNull(result);
        Assert.Equal(ThreadID, result.Value.ThreadID);
        Assert.Equal(5, result.Value.Message.ID);
        Assert.Equal("kromby", result.Value.Message.Username);
        Assert.Equal("Góður\nbjór", result.Value.Message.Text);
        Assert.Equal(55, result.Value.Message.ImageID);
        Assert.Equal(inserted, result.Value.Message.Created);
    }

    [Fact]
    public async Task HressChatAccess_GetLatestMessage_NoMessages_ReturnsNull()
    {
        // ARRANGE
        var chatData = new Mock<IChatDataAccess>();
        chatData.Setup(d => d.GetLatestMessageAsync(It.IsAny<IReadOnlyCollection<int>>())).ReturnsAsync((HressChat.ChatMessage?)null);
        var chatInteractor = new ChatInteractor(chatData.Object, Images(), new Mock<ILogger<ChatInteractor>>().Object);
        var access = new HressChatAccess(chatInteractor, Images(), CategoryID, new Mock<ILogger<HressChatAccess>>().Object);

        // ACT
        var result = await access.GetLatestMessageAsync(new[] { ThreadID });

        // ASSERT
        Assert.Null(result);
    }

    [Fact]
    public async Task HressChatAccess_MapsChatMessages()
    {
        // ARRANGE
        var inserted = new DateTime(2026, 11, 4, 20, 15, 0, DateTimeKind.Utc);
        var updated = inserted.AddMinutes(5);
        var chatData = new Mock<IChatDataAccess>();
        chatData.Setup(d => d.GetMessagesAsync(ThreadID)).ReturnsAsync(new List<HressChat.ChatMessage>
        {
            new() { ID = 5, ThreadID = ThreadID, UserID = 7, Username = "kromby", AuthorImageID = 55, Text = "Góður<br />bjór", Inserted = inserted, Updated = updated },
        });
        var chatInteractor = new ChatInteractor(chatData.Object, Images(), new Mock<ILogger<ChatInteractor>>().Object);
        var access = new HressChatAccess(chatInteractor, Images(), CategoryID, new Mock<ILogger<HressChatAccess>>().Object);

        // ACT
        var result = await access.GetMessagesAsync(ThreadID);

        // ASSERT
        var message = Assert.Single(result);
        Assert.Equal(5, message.ID);
        Assert.Equal(7, message.UserID);
        Assert.Equal("kromby", message.Username);
        Assert.Equal(55, message.AuthorImageID);
        Assert.Equal("Góður\nbjór", message.Text);
        Assert.Equal(inserted, message.Created);
        Assert.Equal(updated, message.Edited);
    }

    [Fact]
    public async Task Post_ExistingThread_PostsTrimmedText()
    {
        // ARRANGE
        _threadMock.Setup(d => d.GetThreadIDAsync(SeasonID, BeerID)).ReturnsAsync(ThreadID);
        _chatMock.Setup(d => d.PostMessageAsync(ThreadID, UserID, "Góður", null)).ReturnsAsync(new ChatMessage { ID = 9, UserID = UserID, Text = "Góður" });
        var interactor = Arrange();

        // ACT
        var result = await interactor.PostMessageAsync(SeasonID, BeerID, UserID, "  Góður \n");

        // ASSERT
        Assert.Equal(9, result.ID);
        _chatMock.Verify(d => d.CreateThreadAsync(It.IsAny<string>(), It.IsAny<int>()), Times.Never);
    }

    [Fact]
    public async Task Post_FirstMessage_CreatesAndSavesThread()
    {
        // ARRANGE
        _threadMock.Setup(d => d.GetThreadIDAsync(SeasonID, BeerID)).ReturnsAsync((int?)null);
        _chatMock.Setup(d => d.CreateThreadAsync("Tuborg Lille Jul (Jólabjór 2026)", UserID)).ReturnsAsync(ThreadID);
        _threadMock.Setup(d => d.TryAddThreadAsync(SeasonID, BeerID, ThreadID)).ReturnsAsync(true);
        _chatMock.Setup(d => d.PostMessageAsync(ThreadID, UserID, "Fyrstur!", null)).ReturnsAsync(new ChatMessage { ID = 1 });
        var interactor = Arrange();

        // ACT
        await interactor.PostMessageAsync(SeasonID, BeerID, UserID, "Fyrstur!");

        // ASSERT
        _threadMock.Verify(d => d.TryAddThreadAsync(SeasonID, BeerID, ThreadID), Times.Once);
        _chatMock.Verify(d => d.PostMessageAsync(ThreadID, UserID, "Fyrstur!", null), Times.Once);
        _chatMock.Verify(d => d.DeleteThreadAsync(It.IsAny<int>(), It.IsAny<int>()), Times.Never);
    }

    [Fact]
    public async Task Post_FirstMessageRace_DeletesOwnThread_UsesWinners()
    {
        // ARRANGE - another member saved thread 1234 between our lookup and our save.
        const int ownThreadID = 5678;
        _threadMock.SetupSequence(d => d.GetThreadIDAsync(SeasonID, BeerID))
            .ReturnsAsync((int?)null)
            .ReturnsAsync(ThreadID);
        _chatMock.Setup(d => d.CreateThreadAsync(It.IsAny<string>(), UserID)).ReturnsAsync(ownThreadID);
        _threadMock.Setup(d => d.TryAddThreadAsync(SeasonID, BeerID, ownThreadID)).ReturnsAsync(false);
        _chatMock.Setup(d => d.PostMessageAsync(ThreadID, UserID, "Ég líka", null)).ReturnsAsync(new ChatMessage { ID = 2 });
        var interactor = Arrange();

        // ACT
        await interactor.PostMessageAsync(SeasonID, BeerID, UserID, "Ég líka");

        // ASSERT
        _chatMock.Verify(d => d.DeleteThreadAsync(ownThreadID, UserID), Times.Once);
        _chatMock.Verify(d => d.PostMessageAsync(ThreadID, UserID, "Ég líka", null), Times.Once);
        _chatMock.Verify(d => d.PostMessageAsync(ownThreadID, It.IsAny<int>(), It.IsAny<string>(), It.IsAny<int?>()), Times.Never);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   \n ")]
    public async Task Post_BlankText_ThrowsArgument_CreatesNothing(string? text)
    {
        // ARRANGE
        var interactor = Arrange();

        // ACT & ASSERT
        await Assert.ThrowsAnyAsync<ArgumentException>(() => interactor.PostMessageAsync(SeasonID, BeerID, UserID, text));
        _chatMock.Verify(d => d.CreateThreadAsync(It.IsAny<string>(), It.IsAny<int>()), Times.Never);
        _chatMock.Verify(d => d.PostMessageAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<string>(), It.IsAny<int?>()), Times.Never);
    }

    [Fact]
    public async Task Post_TextOver2000_ThrowsArgument()
    {
        // ARRANGE
        var interactor = Arrange();

        // ACT & ASSERT
        await Assert.ThrowsAnyAsync<ArgumentException>(() => interactor.PostMessageAsync(SeasonID, BeerID, UserID, new string('a', 2001)));
        _chatMock.Verify(d => d.PostMessageAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<string>(), It.IsAny<int?>()), Times.Never);
    }

    [Fact]
    public async Task Post_ClosedSeason_ThrowsSeasonClosed()
    {
        // ARRANGE
        _seasonMock.Setup(d => d.GetSeasonsAsync()).ReturnsAsync(new List<Season>
        {
            new() { ID = SeasonID, StartDate = new DateTime(2025, 11, 1, 0, 0, 0, DateTimeKind.Utc), EndDate = new DateTime(2026, 1, 6, 0, 0, 0, DateTimeKind.Utc) }
        });
        var interactor = Arrange();

        // ACT & ASSERT
        await Assert.ThrowsAsync<SeasonClosedException>(() => interactor.PostMessageAsync(SeasonID, BeerID, UserID, "Of seint"));
        _chatMock.Verify(d => d.CreateThreadAsync(It.IsAny<string>(), It.IsAny<int>()), Times.Never);
        _chatMock.Verify(d => d.PostMessageAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<string>(), It.IsAny<int?>()), Times.Never);
    }

    [Fact]
    public async Task Post_BeerNotInSeason_ThrowsKeyNotFound()
    {
        // ARRANGE
        var interactor = Arrange();

        // ACT & ASSERT
        await Assert.ThrowsAsync<KeyNotFoundException>(() => interactor.PostMessageAsync(SeasonID, "old", UserID, "Hvar?"));
        _chatMock.Verify(d => d.CreateThreadAsync(It.IsAny<string>(), It.IsAny<int>()), Times.Never);
    }

    [Fact]
    public async Task HressChatAccess_NoCategorySetting_ThrowsInvalidOperation()
    {
        // ARRANGE
        var chatData = new Mock<IChatDataAccess>();
        var chatInteractor = new ChatInteractor(chatData.Object, Images(), new Mock<ILogger<ChatInteractor>>().Object);
        var access = new HressChatAccess(chatInteractor, Images(), 0, new Mock<ILogger<HressChatAccess>>().Object);

        // ACT & ASSERT - a configuration error (500), not a bad request (400).
        var ex = await Assert.ThrowsAsync<InvalidOperationException>(() => access.CreateThreadAsync("Tuborg Lille Jul (Jólabjór 2026)", UserID));
        Assert.IsNotType<SeasonClosedException>(ex);
        chatData.Verify(d => d.CreateThreadAsync(It.IsAny<int>(), It.IsAny<string>(), It.IsAny<int>(), It.IsAny<DateTime>()), Times.Never);
    }

    [Fact]
    public async Task HressChatAccess_UnknownCategory_ThrowsInvalidOperation()
    {
        // ARRANGE
        var chatData = new Mock<IChatDataAccess>();
        chatData.Setup(d => d.CreateThreadAsync(CategoryID, It.IsAny<string>(), UserID, It.IsAny<DateTime>())).ThrowsAsync(new KeyNotFoundException());
        var chatInteractor = new ChatInteractor(chatData.Object, Images(), new Mock<ILogger<ChatInteractor>>().Object);
        var access = new HressChatAccess(chatInteractor, Images(), CategoryID, new Mock<ILogger<HressChatAccess>>().Object);

        // ACT & ASSERT - not a 404, since the beer exists.
        await Assert.ThrowsAsync<InvalidOperationException>(() => access.CreateThreadAsync("Tuborg Lille Jul (Jólabjór 2026)", UserID));
    }

    [Fact]
    public async Task Post_NotifiesActiveMembersExceptCommenter()
    {
        // ARRANGE
        ArrangeActiveMembers();
        var interactor = Arrange();

        // ACT
        await interactor.PostMessageAsync(SeasonID, BeerID, UserID, "Góður\n\nbjór");

        // ASSERT
        Assert.Equal(new int?[] { 8, 9, 10 }, _saved.Select(n => n.RecipientUserID).Order());
        Assert.All(_saved, n =>
        {
            Assert.Equal(NotificationTypes.BeerChat, n.Type);
            Assert.Equal("kromby um Tuborg Lille Jul: Góður bjór", n.Title);
            Assert.Equal($"/beer/{BeerID}", n.Link);
            Assert.Null(n.ExcludedUserID);
        });
        _queue.Verify(q => q.EnqueueAsync(It.IsAny<string>()), Times.Exactly(3));
        _queue.Verify(q => q.EnqueueAsync($"id-{UserID}"), Times.Never);
    }

    [Fact]
    public async Task Post_LongComment_TitleTruncated()
    {
        // ARRANGE
        ArrangeActiveMembers();
        var interactor = Arrange();

        // ACT
        await interactor.PostMessageAsync(SeasonID, BeerID, UserID, new string('a', 500));

        // ASSERT
        Assert.All(_saved, n =>
        {
            Assert.Equal(NotificationInteractor.TitleMaxLength, n.Title.Length);
            Assert.StartsWith("kromby um Tuborg Lille Jul: aaa", n.Title);
            Assert.EndsWith("…", n.Title);
        });
    }

    [Fact]
    public async Task Post_OnlyCommenterActive_NothingSaved()
    {
        // ARRANGE
        _threadMock.Setup(d => d.GetThreadIDAsync(SeasonID, BeerID)).ReturnsAsync(ThreadID);
        _chatMock.Setup(d => d.GetPosterIDsAsync(It.IsAny<DateTime>())).ReturnsAsync(new List<int> { UserID });
        _chatMock.Setup(d => d.PostMessageAsync(ThreadID, UserID, "Góður", null)).ReturnsAsync(new ChatMessage { ID = 9, UserID = UserID, Username = "kromby", Text = "Góður" });
        var interactor = Arrange();

        // ACT
        await interactor.PostMessageAsync(SeasonID, BeerID, UserID, "Góður");

        // ASSERT
        _notifications.Verify(n => n.SaveAsync(It.IsAny<Notification>()), Times.Never);
    }

    [Fact]
    public async Task Post_ActivityLookupFails_StillReturnsMessage()
    {
        // ARRANGE
        ArrangeActiveMembers();
        _ratingMock.Setup(d => d.GetRatingsAsync(It.IsAny<string>())).ThrowsAsync(new InvalidOperationException("storage down"));
        var interactor = Arrange();

        // ACT
        var result = await interactor.PostMessageAsync(SeasonID, BeerID, UserID, "Góður");

        // ASSERT
        Assert.Equal(9, result.ID);
        _notifications.Verify(n => n.SaveAsync(It.IsAny<Notification>()), Times.Never);
    }

    [Fact]
    public async Task Post_SavingNotificationFails_StillReturnsMessage()
    {
        // ARRANGE
        ArrangeActiveMembers();
        _notifications.Setup(n => n.SaveAsync(It.IsAny<Notification>())).ThrowsAsync(new InvalidOperationException("storage down"));
        var interactor = Arrange();

        // ACT
        var result = await interactor.PostMessageAsync(SeasonID, BeerID, UserID, "Góður");

        // ASSERT
        Assert.Equal(9, result.ID);
    }

    [Fact]
    public async Task Post_NotifierHangs_StillReturnsWithinTimeout()
    {
        // ARRANGE
        ArrangeActiveMembers();
        _notifications.Setup(n => n.SaveAsync(It.IsAny<Notification>())).Returns(new TaskCompletionSource<Notification>().Task);
        var interactor = Arrange(TimeSpan.FromMilliseconds(50));

        // ACT
        var task = interactor.PostMessageAsync(SeasonID, BeerID, UserID, "Góður");
        var completed = await Task.WhenAny(task, Task.Delay(TimeSpan.FromSeconds(3)));

        // ASSERT
        Assert.Same(task, completed);
        Assert.Equal(9, (await task).ID);
    }

    [Fact]
    public async Task HressChatAccess_GetPosterIDs_UsesCategory()
    {
        // ARRANGE
        var since = new DateTime(2026, 5, 22, 0, 0, 0, DateTimeKind.Utc);
        var chatData = new Mock<IChatDataAccess>();
        chatData.Setup(d => d.GetPosterIDsAsync(CategoryID, since)).ReturnsAsync(new List<int> { 7, 8 });
        var chatInteractor = new ChatInteractor(chatData.Object, Images(), new Mock<ILogger<ChatInteractor>>().Object);
        var access = new HressChatAccess(chatInteractor, Images(), CategoryID, new Mock<ILogger<HressChatAccess>>().Object);

        // ACT
        var result = await access.GetPosterIDsAsync(since);

        // ASSERT
        Assert.Equal(new[] { 7, 8 }, result);
    }

    [Fact]
    public async Task HressChatAccess_GetPosterIDs_NoCategorySetting_ThrowsInvalidOperation()
    {
        // ARRANGE
        var chatData = new Mock<IChatDataAccess>();
        var chatInteractor = new ChatInteractor(chatData.Object, Images(), new Mock<ILogger<ChatInteractor>>().Object);
        var access = new HressChatAccess(chatInteractor, Images(), 0, new Mock<ILogger<HressChatAccess>>().Object);

        // ACT & ASSERT
        await Assert.ThrowsAsync<InvalidOperationException>(() => access.GetPosterIDsAsync(DateTime.UtcNow));
        chatData.Verify(d => d.GetPosterIDsAsync(It.IsAny<int>(), It.IsAny<DateTime>()), Times.Never);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("  \n ")]
    public async Task Post_PhotoOnly_PostsEmptyTextWithImage(string? text)
    {
        // ARRANGE
        _threadMock.Setup(d => d.GetThreadIDAsync(SeasonID, BeerID)).ReturnsAsync(ThreadID);
        _chatMock.Setup(d => d.ImageExistsAsync(55)).ReturnsAsync(true);
        _chatMock.Setup(d => d.PostMessageAsync(ThreadID, UserID, string.Empty, 55)).ReturnsAsync(new ChatMessage { ID = 9, ImageID = 55 });
        var interactor = Arrange();

        // ACT
        var result = await interactor.PostMessageAsync(SeasonID, BeerID, UserID, text, 55);

        // ASSERT
        Assert.Equal(55, result.ImageID);
        _chatMock.Verify(d => d.PostMessageAsync(ThreadID, UserID, string.Empty, 55), Times.Once);
    }

    [Fact]
    public async Task Post_TextAndPhoto_PostsBoth()
    {
        // ARRANGE
        _threadMock.Setup(d => d.GetThreadIDAsync(SeasonID, BeerID)).ReturnsAsync(ThreadID);
        _chatMock.Setup(d => d.ImageExistsAsync(55)).ReturnsAsync(true);
        _chatMock.Setup(d => d.PostMessageAsync(ThreadID, UserID, "Góður", 55)).ReturnsAsync(new ChatMessage { ID = 9, ImageID = 55, Text = "Góður" });
        var interactor = Arrange();

        // ACT
        var result = await interactor.PostMessageAsync(SeasonID, BeerID, UserID, " Góður ", 55);

        // ASSERT
        Assert.Equal(55, result.ImageID);
        Assert.Equal("Góður", result.Text);
    }

    [Fact]
    public async Task Post_UnknownImage_ThrowsArgument_CreatesNothing()
    {
        // ARRANGE - the beer's first message, so a thread would be created.
        _threadMock.Setup(d => d.GetThreadIDAsync(SeasonID, BeerID)).ReturnsAsync((int?)null);
        _chatMock.Setup(d => d.ImageExistsAsync(55)).ReturnsAsync(false);
        var interactor = Arrange();

        // ACT & ASSERT
        await Assert.ThrowsAnyAsync<ArgumentException>(() => interactor.PostMessageAsync(SeasonID, BeerID, UserID, "Góður", 55));
        _chatMock.Verify(d => d.CreateThreadAsync(It.IsAny<string>(), It.IsAny<int>()), Times.Never);
        _chatMock.Verify(d => d.PostMessageAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<string>(), It.IsAny<int?>()), Times.Never);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    public async Task Post_InvalidImageID_ThrowsArgument(int imageID)
    {
        // ARRANGE
        var interactor = Arrange();

        // ACT & ASSERT
        await Assert.ThrowsAnyAsync<ArgumentException>(() => interactor.PostMessageAsync(SeasonID, BeerID, UserID, "Góður", imageID));
        _chatMock.Verify(d => d.PostMessageAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<string>(), It.IsAny<int?>()), Times.Never);
    }

    [Fact]
    public async Task Post_PhotoOnly_NotificationSaysPhoto()
    {
        // ARRANGE
        ArrangeActiveMembers();
        _chatMock.Setup(d => d.ImageExistsAsync(55)).ReturnsAsync(true);
        var interactor = Arrange();

        // ACT
        await interactor.PostMessageAsync(SeasonID, BeerID, UserID, null, 55);

        // ASSERT
        Assert.Equal(3, _saved.Count);
        Assert.All(_saved, n => Assert.Equal("kromby um Tuborg Lille Jul: 📷 mynd", n.Title));
    }

    [Fact]
    public async Task Post_TextAndPhoto_NotificationKeepsText()
    {
        // ARRANGE
        ArrangeActiveMembers();
        _chatMock.Setup(d => d.ImageExistsAsync(55)).ReturnsAsync(true);
        var interactor = Arrange();

        // ACT
        await interactor.PostMessageAsync(SeasonID, BeerID, UserID, "Sjáið dósina", 55);

        // ASSERT
        Assert.All(_saved, n => Assert.Equal("kromby um Tuborg Lille Jul: Sjáið dósina", n.Title));
    }

    [Fact]
    public async Task HressChatAccess_PassesAndReturnsImageID()
    {
        // ARRANGE
        var chatData = new Mock<IChatDataAccess>();
        _imageInfo.Setup(d => d.ImageExistsAsync(55)).ReturnsAsync(true);
        chatData.Setup(d => d.AddMessageAsync(ThreadID, UserID, string.Empty, 55, It.IsAny<DateTime>())).ReturnsAsync(99);
        chatData.Setup(d => d.GetMessageAsync(99)).ReturnsAsync(new HressChat.ChatMessage { ID = 99, ThreadID = ThreadID, UserID = UserID, ImageID = 55 });
        chatData.Setup(d => d.GetMessagesAsync(ThreadID)).ReturnsAsync(new List<HressChat.ChatMessage>
        {
            new() { ID = 99, ThreadID = ThreadID, UserID = UserID, ImageID = 55 },
            new() { ID = 100, ThreadID = ThreadID, UserID = UserID, Text = "Góður" },
        });
        var chatInteractor = new ChatInteractor(chatData.Object, Images(), new Mock<ILogger<ChatInteractor>>().Object);
        var access = new HressChatAccess(chatInteractor, Images(), CategoryID, new Mock<ILogger<HressChatAccess>>().Object);

        // ACT
        var posted = await access.PostMessageAsync(ThreadID, UserID, string.Empty, 55);
        var messages = await access.GetMessagesAsync(ThreadID);
        var exists = await access.ImageExistsAsync(55);

        // ASSERT
        Assert.Equal(55, posted.ImageID);
        Assert.Equal(new int?[] { 55, null }, messages.Select(m => m.ImageID));
        Assert.True(exists);
    }

    [Fact]
    public async Task Edit_ExistingMessage_TrimsAndUpdatesWithoutNotifying()
    {
        // ARRANGE
        var editedAt = new DateTime(2026, 12, 20, 15, 30, 0, DateTimeKind.Utc);
        _threadMock.Setup(d => d.GetThreadIDAsync(SeasonID, BeerID)).ReturnsAsync(ThreadID);
        _chatMock.Setup(d => d.EditMessageAsync(ThreadID, 9, UserID, "Breytt", null))
            .ReturnsAsync(new ChatMessage { ID = 9, UserID = UserID, Text = "Breytt", Edited = editedAt });
        var interactor = Arrange();

        // ACT
        var result = await interactor.EditMessageAsync(SeasonID, BeerID, 9, UserID, "  Breytt \n");

        // ASSERT
        Assert.Equal("Breytt", result.Text);
        Assert.Equal(editedAt, result.Edited);
        _notifications.Verify(n => n.SaveAsync(It.IsAny<Notification>()), Times.Never);
    }

    [Fact]
    public async Task Edit_PhotoOnly_ValidatesImageAndUpdates()
    {
        // ARRANGE
        _threadMock.Setup(d => d.GetThreadIDAsync(SeasonID, BeerID)).ReturnsAsync(ThreadID);
        _chatMock.Setup(d => d.ImageExistsAsync(66)).ReturnsAsync(true);
        _chatMock.Setup(d => d.EditMessageAsync(ThreadID, 9, UserID, string.Empty, 66))
            .ReturnsAsync(new ChatMessage { ID = 9, UserID = UserID, Text = string.Empty, ImageID = 66 });
        var interactor = Arrange();

        // ACT
        var result = await interactor.EditMessageAsync(SeasonID, BeerID, 9, UserID, "   ", 66);

        // ASSERT
        Assert.Equal(66, result.ImageID);
        _chatMock.Verify(d => d.EditMessageAsync(ThreadID, 9, UserID, string.Empty, 66), Times.Once);
    }

    [Fact]
    public async Task Edit_BlankTextAndNoPhoto_ThrowsArgument()
    {
        // ARRANGE
        var interactor = Arrange();

        // ACT & ASSERT
        await Assert.ThrowsAnyAsync<ArgumentException>(() => interactor.EditMessageAsync(SeasonID, BeerID, 9, UserID, "   ", null));
        _chatMock.Verify(d => d.EditMessageAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<int>(), It.IsAny<string>(), It.IsAny<int?>()), Times.Never);
    }

    [Fact]
    public async Task Edit_UnknownImage_ThrowsArgument()
    {
        // ARRANGE
        _chatMock.Setup(d => d.ImageExistsAsync(66)).ReturnsAsync(false);
        var interactor = Arrange();

        // ACT & ASSERT
        await Assert.ThrowsAnyAsync<ArgumentException>(() => interactor.EditMessageAsync(SeasonID, BeerID, 9, UserID, "Ný mynd", 66));
        _chatMock.Verify(d => d.EditMessageAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<int>(), It.IsAny<string>(), It.IsAny<int?>()), Times.Never);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    public async Task Edit_InvalidImageID_ThrowsArgument(int imageID)
    {
        // ARRANGE
        var interactor = Arrange();

        // ACT & ASSERT
        await Assert.ThrowsAnyAsync<ArgumentException>(() => interactor.EditMessageAsync(SeasonID, BeerID, 9, UserID, "Breytt", imageID));
        _chatMock.Verify(d => d.EditMessageAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<int>(), It.IsAny<string>(), It.IsAny<int?>()), Times.Never);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    public async Task Edit_InvalidMessageID_ThrowsArgument(int messageID)
    {
        // ARRANGE
        var interactor = Arrange();

        // ACT & ASSERT
        await Assert.ThrowsAnyAsync<ArgumentException>(() => interactor.EditMessageAsync(SeasonID, BeerID, messageID, UserID, "Breytt"));
        _chatMock.Verify(d => d.EditMessageAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<int>(), It.IsAny<string>(), It.IsAny<int?>()), Times.Never);
    }

    [Fact]
    public async Task Edit_TextOver2000_ThrowsArgument()
    {
        // ARRANGE
        var interactor = Arrange();

        // ACT & ASSERT
        await Assert.ThrowsAnyAsync<ArgumentException>(() => interactor.EditMessageAsync(SeasonID, BeerID, 9, UserID, new string('a', 2001)));
        _chatMock.Verify(d => d.EditMessageAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<int>(), It.IsAny<string>(), It.IsAny<int?>()), Times.Never);
    }

    [Fact]
    public async Task Edit_ClosedSeason_ThrowsSeasonClosed()
    {
        // ARRANGE
        _seasonMock.Setup(d => d.GetSeasonsAsync()).ReturnsAsync(new List<Season>
        {
            new() { ID = SeasonID, StartDate = new DateTime(2025, 11, 1, 0, 0, 0, DateTimeKind.Utc), EndDate = new DateTime(2026, 1, 6, 0, 0, 0, DateTimeKind.Utc) }
        });
        var interactor = Arrange();

        // ACT & ASSERT
        await Assert.ThrowsAsync<SeasonClosedException>(() => interactor.EditMessageAsync(SeasonID, BeerID, 9, UserID, "Of seint"));
        _chatMock.Verify(d => d.EditMessageAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<int>(), It.IsAny<string>(), It.IsAny<int?>()), Times.Never);
    }

    [Fact]
    public async Task Edit_NoThread_ThrowsKeyNotFound()
    {
        // ARRANGE
        _threadMock.Setup(d => d.GetThreadIDAsync(SeasonID, BeerID)).ReturnsAsync((int?)null);
        var interactor = Arrange();

        // ACT & ASSERT
        await Assert.ThrowsAsync<KeyNotFoundException>(() => interactor.EditMessageAsync(SeasonID, BeerID, 9, UserID, "Breytt"));
    }

    [Fact]
    public async Task Delete_ExistingMessage_DeletesInThread()
    {
        // ARRANGE
        _threadMock.Setup(d => d.GetThreadIDAsync(SeasonID, BeerID)).ReturnsAsync(ThreadID);
        var interactor = Arrange();

        // ACT
        await interactor.DeleteMessageAsync(SeasonID, BeerID, 9, UserID);

        // ASSERT
        _chatMock.Verify(d => d.DeleteMessageAsync(ThreadID, 9, UserID), Times.Once);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    public async Task Delete_InvalidMessageID_ThrowsArgument(int messageID)
    {
        // ARRANGE
        var interactor = Arrange();

        // ACT & ASSERT
        await Assert.ThrowsAnyAsync<ArgumentException>(() => interactor.DeleteMessageAsync(SeasonID, BeerID, messageID, UserID));
        _chatMock.Verify(d => d.DeleteMessageAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<int>()), Times.Never);
    }

    [Fact]
    public async Task Delete_ClosedSeason_ThrowsSeasonClosed()
    {
        // ARRANGE
        _seasonMock.Setup(d => d.GetSeasonsAsync()).ReturnsAsync(new List<Season>
        {
            new() { ID = SeasonID, StartDate = new DateTime(2025, 11, 1, 0, 0, 0, DateTimeKind.Utc), EndDate = new DateTime(2026, 1, 6, 0, 0, 0, DateTimeKind.Utc) }
        });
        var interactor = Arrange();

        // ACT & ASSERT
        await Assert.ThrowsAsync<SeasonClosedException>(() => interactor.DeleteMessageAsync(SeasonID, BeerID, 9, UserID));
        _chatMock.Verify(d => d.DeleteMessageAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<int>()), Times.Never);
    }

    [Fact]
    public async Task Delete_NoThread_ThrowsKeyNotFound()
    {
        // ARRANGE
        _threadMock.Setup(d => d.GetThreadIDAsync(SeasonID, BeerID)).ReturnsAsync((int?)null);
        var interactor = Arrange();

        // ACT & ASSERT
        await Assert.ThrowsAsync<KeyNotFoundException>(() => interactor.DeleteMessageAsync(SeasonID, BeerID, 9, UserID));
    }

    [Fact]
    public async Task HressChatAccess_EditsAndDeletesMessage()
    {
        // ARRANGE
        var editedAt = new DateTime(2026, 12, 20, 15, 30, 0, DateTimeKind.Utc);
        var chatData = new Mock<IChatDataAccess>();
        _imageInfo.Setup(d => d.ImageExistsAsync(66)).ReturnsAsync(true);
        chatData.SetupSequence(d => d.GetMessageAsync(99))
            .ReturnsAsync(new HressChat.ChatMessage { ID = 99, ThreadID = ThreadID, UserID = UserID, Text = "Gamall", ImageID = 55 })
            .ReturnsAsync(new HressChat.ChatMessage { ID = 99, ThreadID = ThreadID, UserID = UserID, Username = "kromby", Text = "Nýr<br />texti", ImageID = 66, Updated = editedAt })
            .ReturnsAsync(new HressChat.ChatMessage { ID = 99, ThreadID = ThreadID, UserID = UserID, Text = "Nýr<br />texti", ImageID = 66 });
        chatData.Setup(d => d.UpdateMessageAsync(ThreadID, 99, UserID, "Nýr<br />texti", 66, It.IsAny<DateTime>())).ReturnsAsync(true);
        chatData.Setup(d => d.DeleteMessageAsync(ThreadID, 99, UserID, It.IsAny<DateTime>())).ReturnsAsync(true);
        var chatInteractor = new ChatInteractor(chatData.Object, Images(), new Mock<ILogger<ChatInteractor>>().Object);
        var access = new HressChatAccess(chatInteractor, Images(), CategoryID, new Mock<ILogger<HressChatAccess>>().Object);

        // ACT
        var edited = await access.EditMessageAsync(ThreadID, 99, UserID, "Nýr\ntexti", 66);
        await access.DeleteMessageAsync(ThreadID, 99, UserID);

        // ASSERT
        Assert.Equal("Nýr\ntexti", edited.Text);
        Assert.Equal(66, edited.ImageID);
        Assert.Equal(editedAt, edited.Edited);
        chatData.Verify(d => d.DeleteMessageAsync(ThreadID, 99, UserID, It.IsAny<DateTime>()), Times.Once);
    }
}
