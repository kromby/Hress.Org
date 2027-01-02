using Ez.Hress.Notifications.Entities;
using Ez.Hress.Notifications.UseCases;
using Ez.Hress.Scripts.Entities;
using Ez.Hress.Scripts.UseCases;
using Ez.Hress.Shared.Entities;
using Microsoft.Extensions.Logging;
using Moq;
using Newtonsoft.Json;
using Newtonsoft.Json.Serialization;

namespace Ez.Hress.UnitTest.Scripts;

public class NewsCommentInteractorTests
{
    private readonly Mock<INewsDataAccess> _newsDataAccess = new();
    private readonly Mock<INewsCommentDataAccess> _commentDataAccess = new();
    private readonly Mock<INotificationDataAccess> _notifications = new();
    private readonly Mock<IPushQueue> _queue = new();
    private readonly Mock<ILogger<NewsCommentInteractor>> _log = new();

    public NewsCommentInteractorTests()
    {
        _notifications.Setup(n => n.SaveIfNewAsync(It.IsAny<Notification>()))
            .ReturnsAsync((Notification n) => { n.ID = $"saved-{n.RecipientUserID}"; return n; });
        _commentDataAccess.Setup(c => c.GetCommenterIdsAsync(It.IsAny<int>()))
            .ReturnsAsync(new List<int>());
    }

    private NotificationInteractor CreateNotificationInteractor() => new(
        _notifications.Object,
        Mock.Of<INotificationSeenDataAccess>(),
        Mock.Of<IPushSubscriptionDataAccess>(),
        _queue.Object,
        Mock.Of<ILogger<NotificationInteractor>>());

    private NewsCommentInteractor CreateSut(TimeSpan? notifyTimeout = null) => new(
        _newsDataAccess.Object,
        _commentDataAccess.Object,
        CreateNotificationInteractor(),
        _log.Object,
        notifyTimeout);

    private void SetupNews(int newsId, int authorId = 10, string name = "Frétt")
    {
        _newsDataAccess.Setup(n => n.GetNews(newsId))
            .ReturnsAsync(new News { ID = newsId, Name = name, InsertedBy = authorId });
    }

    private static NewsComment MakeComment(int id, int newsId, int userId, string content = "Athugasemd", string username = "jon") => new()
    {
        ID = id,
        NewsId = newsId,
        Content = content,
        InsertedBy = userId,
        Inserted = new DateTime(2026, 11, 22, 12, 0, 0, DateTimeKind.Utc),
        Author = new UserBasicEntity { ID = userId, Username = username },
    };

    [Fact]
    public async Task GetComments_ReturnsCommentsForExistingNews()
    {
        SetupNews(42);
        IList<NewsComment> comments = new List<NewsComment>
        {
            MakeComment(1, 42, 10, "Fyrst", "author"),
            MakeComment(2, 42, 20, "Næst", "jon"),
        };
        _commentDataAccess.Setup(c => c.GetCommentsAsync(42)).ReturnsAsync(comments);

        var result = await CreateSut().GetCommentsAsync(42);

        Assert.Same(comments, result);
        Assert.Equal(2, result.Count);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-5)]
    [InlineData(999)]
    public async Task GetComments_UnknownOrDeletedNews_ThrowsKeyNotFound(int newsId)
    {
        _newsDataAccess.Setup(n => n.GetNews(newsId)).ReturnsAsync(new News());

        await Assert.ThrowsAsync<KeyNotFoundException>(() => CreateSut().GetCommentsAsync(newsId));
        _commentDataAccess.Verify(c => c.GetCommentsAsync(It.IsAny<int>()), Times.Never);
    }

    [Fact]
    public async Task AddComment_ValidInput_TrimsSavesAndReturnsCreatedComment()
    {
        SetupNews(42, authorId: 10, name: "Stórfrétt");
        string? savedContent = null;
        int savedUserId = 0;
        _commentDataAccess.Setup(c => c.AddCommentAsync(42, 20, It.IsAny<string>(), It.IsAny<DateTime>()))
            .Callback<int, int, string, DateTime>((_, u, content, _) => { savedUserId = u; savedContent = content; })
            .ReturnsAsync(101);
        var created = MakeComment(101, 42, 20, "Góð frétt!", "jon");
        _commentDataAccess.Setup(c => c.GetCommentAsync(42, 101)).ReturnsAsync(created);

        var result = await CreateSut().AddCommentAsync(42, 20, "  Góð frétt!  ");

        Assert.Equal(101, result.ID);
        Assert.Equal(20, savedUserId);
        Assert.Equal("Góð frétt!", savedContent);
        Assert.Equal("jon", result.Author?.Username);
    }

    [Fact]
    public async Task AddComment_Exact2000CharsAfterTrim_Succeeds()
    {
        SetupNews(42, authorId: 10);
        var content = "  " + new string('a', 2000) + "  ";
        _commentDataAccess.Setup(c => c.AddCommentAsync(42, 20, new string('a', 2000), It.IsAny<DateTime>()))
            .ReturnsAsync(101);
        _commentDataAccess.Setup(c => c.GetCommentAsync(42, 101))
            .ReturnsAsync(MakeComment(101, 42, 20, new string('a', 2000)));

        var result = await CreateSut().AddCommentAsync(42, 20, content);

        Assert.Equal(101, result.ID);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   \t\r\n  ")]
    public async Task AddComment_EmptyOrWhitespace_ThrowsArgumentException(string? content)
    {
        SetupNews(42);

        await Assert.ThrowsAsync<ArgumentException>(() => CreateSut().AddCommentAsync(42, 20, content));
        _commentDataAccess.Verify(c => c.AddCommentAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<string>(), It.IsAny<DateTime>()), Times.Never);
    }

    [Fact]
    public async Task AddComment_TooLong_ThrowsArgumentException()
    {
        SetupNews(42);

        await Assert.ThrowsAsync<ArgumentException>(() => CreateSut().AddCommentAsync(42, 20, new string('x', 2001)));
        _commentDataAccess.Verify(c => c.AddCommentAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<string>(), It.IsAny<DateTime>()), Times.Never);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    public async Task AddComment_InvalidUser_ThrowsArgumentException(int userId)
    {
        SetupNews(42);

        await Assert.ThrowsAsync<ArgumentException>(() => CreateSut().AddCommentAsync(42, userId, "Halló"));
        _commentDataAccess.Verify(c => c.AddCommentAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<string>(), It.IsAny<DateTime>()), Times.Never);
    }

    [Fact]
    public async Task AddComment_UnknownNews_ThrowsKeyNotFound()
    {
        _newsDataAccess.Setup(n => n.GetNews(99)).ReturnsAsync(new News());

        await Assert.ThrowsAsync<KeyNotFoundException>(() => CreateSut().AddCommentAsync(99, 20, "Halló"));
        _commentDataAccess.Verify(c => c.AddCommentAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<string>(), It.IsAny<DateTime>()), Times.Never);
    }

    [Fact]
    public async Task AddComment_NotifiesNewsAuthorAndEarlierCommenters_ExcludesCommenterAndDeduplicates()
    {
        SetupNews(42, authorId: 10, name: "Stórfrétt");
        _commentDataAccess.Setup(c => c.AddCommentAsync(42, 30, "Flott", It.IsAny<DateTime>())).ReturnsAsync(500);
        _commentDataAccess.Setup(c => c.GetCommentAsync(42, 500)).ReturnsAsync(MakeComment(500, 42, 30, "Flott", "Kalli"));
        // Author 10 also commented earlier, 20 commented twice, and 30 is the new commenter.
        _commentDataAccess.Setup(c => c.GetCommenterIdsAsync(42)).ReturnsAsync(new List<int> { 10, 20, 20, 30 });

        var saved = new List<Notification>();
        _notifications.Setup(n => n.SaveIfNewAsync(It.IsAny<Notification>()))
            .Callback<Notification>(n => { lock (saved) saved.Add(n); })
            .ReturnsAsync((Notification n) => { n.ID = $"id-{n.RecipientUserID}"; return n; });

        await CreateSut().AddCommentAsync(42, 30, "Flott");

        Assert.Equal(new int?[] { 10, 20 }, saved.Select(n => n.RecipientUserID).Order());
        Assert.All(saved, n =>
        {
            Assert.Equal(NotificationTypes.NewsComment, n.Type);
            Assert.Equal("Kalli skrifaði athugasemd við „Stórfrétt“", n.Title);
            Assert.Equal("/news/42", n.Link);
            Assert.Equal("newsComment-500", n.Key);
        });
        _queue.Verify(q => q.EnqueueAsync("id-10"), Times.Once);
        _queue.Verify(q => q.EnqueueAsync("id-20"), Times.Once);
    }

    [Fact]
    public async Task AddComment_AuthorCommentsOnOwnNewsWithNoOtherCommenters_NotifiesNobody()
    {
        SetupNews(42, authorId: 10, name: "Mín frétt");
        _commentDataAccess.Setup(c => c.AddCommentAsync(42, 10, "Viðbót", It.IsAny<DateTime>())).ReturnsAsync(501);
        _commentDataAccess.Setup(c => c.GetCommentAsync(42, 501)).ReturnsAsync(MakeComment(501, 42, 10, "Viðbót", "Author"));
        _commentDataAccess.Setup(c => c.GetCommenterIdsAsync(42)).ReturnsAsync(new List<int> { 10 });

        await CreateSut().AddCommentAsync(42, 10, "Viðbót");

        _notifications.Verify(n => n.SaveIfNewAsync(It.IsAny<Notification>()), Times.Never);
        _queue.Verify(q => q.EnqueueAsync(It.IsAny<string>()), Times.Never);
    }

    [Fact]
    public async Task AddComment_NotificationFailure_StillReturnsComment()
    {
        SetupNews(42, authorId: 10, name: "Frétt");
        _commentDataAccess.Setup(c => c.AddCommentAsync(42, 20, "Halló", It.IsAny<DateTime>())).ReturnsAsync(502);
        _commentDataAccess.Setup(c => c.GetCommentAsync(42, 502)).ReturnsAsync(MakeComment(502, 42, 20, "Halló", "Jón"));
        _commentDataAccess.Setup(c => c.GetCommenterIdsAsync(42)).ThrowsAsync(new InvalidOperationException("db blip"));

        var result = await CreateSut().AddCommentAsync(42, 20, "Halló");

        Assert.Equal(502, result.ID);
    }

    [Fact]
    public async Task AddComment_NotifierHangs_StillReturnsWithinTimeout()
    {
        SetupNews(42, authorId: 10, name: "Frétt");
        _commentDataAccess.Setup(c => c.AddCommentAsync(42, 20, "Halló", It.IsAny<DateTime>())).ReturnsAsync(503);
        _commentDataAccess.Setup(c => c.GetCommentAsync(42, 503)).ReturnsAsync(MakeComment(503, 42, 20, "Halló", "Jón"));
        _notifications.Setup(n => n.SaveIfNewAsync(It.IsAny<Notification>()))
            .Returns(new TaskCompletionSource<Notification?>().Task);

        var task = CreateSut(TimeSpan.FromMilliseconds(50)).AddCommentAsync(42, 20, "Halló");
        var completed = await Task.WhenAny(task, Task.Delay(TimeSpan.FromSeconds(3)));

        Assert.Same(task, completed);
        Assert.Equal(503, (await task).ID);
    }

    [Fact]
    public async Task UpdateComment_AuthorCanEdit_TrimsSetsUpdated_AndDoesNotNotify()
    {
        var existing = MakeComment(10, 42, 20, "Gamall texti", "jon");
        _commentDataAccess.Setup(c => c.GetCommentAsync(42, 10)).ReturnsAsync(existing);
        _commentDataAccess.Setup(c => c.UpdateCommentAsync(42, 10, 20, "Nýr texti", It.IsAny<DateTime>()))
            .ReturnsAsync(true);

        var result = await CreateSut().UpdateCommentAsync(42, 10, 20, "  Nýr texti  ");

        Assert.Equal("Nýr texti", result.Content);
        Assert.NotNull(result.Updated);
        Assert.Equal(20, result.UpdatedBy);
        _notifications.Verify(n => n.SaveIfNewAsync(It.IsAny<Notification>()), Times.Never);
        _notifications.Verify(n => n.SaveAsync(It.IsAny<Notification>()), Times.Never);
        _queue.Verify(q => q.EnqueueAsync(It.IsAny<string>()), Times.Never);
    }

    [Fact]
    public async Task UpdateComment_NonAuthor_ThrowsUnauthorized()
    {
        _commentDataAccess.Setup(c => c.GetCommentAsync(42, 10)).ReturnsAsync(MakeComment(10, 42, 20));

        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => CreateSut().UpdateCommentAsync(42, 10, 99, "Breytt"));
        _commentDataAccess.Verify(c => c.UpdateCommentAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<int>(), It.IsAny<string>(), It.IsAny<DateTime>()), Times.Never);
    }

    [Fact]
    public async Task UpdateComment_MissingOrDeletedOrWrongNews_ThrowsKeyNotFound()
    {
        _commentDataAccess.Setup(c => c.GetCommentAsync(42, 10)).ReturnsAsync((NewsComment?)null);

        await Assert.ThrowsAsync<KeyNotFoundException>(() => CreateSut().UpdateCommentAsync(42, 10, 20, "Breytt"));
        _commentDataAccess.Verify(c => c.UpdateCommentAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<int>(), It.IsAny<string>(), It.IsAny<DateTime>()), Times.Never);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public async Task UpdateComment_EmptyContent_ThrowsArgumentException(string? content)
    {
        await Assert.ThrowsAsync<ArgumentException>(() => CreateSut().UpdateCommentAsync(42, 10, 20, content));
        _commentDataAccess.Verify(c => c.UpdateCommentAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<int>(), It.IsAny<string>(), It.IsAny<DateTime>()), Times.Never);
    }

    [Fact]
    public async Task UpdateComment_TooLongContent_ThrowsArgumentException()
    {
        await Assert.ThrowsAsync<ArgumentException>(() => CreateSut().UpdateCommentAsync(42, 10, 20, new string('a', 2001)));
        _commentDataAccess.Verify(c => c.UpdateCommentAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<int>(), It.IsAny<string>(), It.IsAny<DateTime>()), Times.Never);
    }

    [Fact]
    public async Task DeleteComment_AuthorCanDelete()
    {
        _commentDataAccess.Setup(c => c.GetCommentAsync(42, 10)).ReturnsAsync(MakeComment(10, 42, 20));
        _commentDataAccess.Setup(c => c.DeleteCommentAsync(42, 10, 20, It.IsAny<DateTime>())).ReturnsAsync(true);

        await CreateSut().DeleteCommentAsync(42, 10, 20);

        _commentDataAccess.Verify(c => c.DeleteCommentAsync(42, 10, 20, It.IsAny<DateTime>()), Times.Once);
    }

    [Fact]
    public async Task DeleteComment_NonAuthor_ThrowsUnauthorized()
    {
        _commentDataAccess.Setup(c => c.GetCommentAsync(42, 10)).ReturnsAsync(MakeComment(10, 42, 20));

        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => CreateSut().DeleteCommentAsync(42, 10, 99));
        _commentDataAccess.Verify(c => c.DeleteCommentAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<int>(), It.IsAny<DateTime>()), Times.Never);
    }

    [Fact]
    public async Task DeleteComment_WrongNewsOrMissing_ThrowsKeyNotFound()
    {
        _commentDataAccess.Setup(c => c.GetCommentAsync(99, 10)).ReturnsAsync((NewsComment?)null);

        await Assert.ThrowsAsync<KeyNotFoundException>(() => CreateSut().DeleteCommentAsync(99, 10, 20));
        _commentDataAccess.Verify(c => c.DeleteCommentAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<int>(), It.IsAny<DateTime>()), Times.Never);
    }

    [Fact]
    public void News_JsonSerialization_AlwaysIncludesZeroCommentCount()
    {
        var json = JsonConvert.SerializeObject(new News { ID = 42, Name = "Frétt", CommentCount = 0 }, new JsonSerializerSettings
        {
            NullValueHandling = NullValueHandling.Ignore,
            DefaultValueHandling = DefaultValueHandling.Ignore,
            ContractResolver = new CamelCasePropertyNamesContractResolver(),
        });

        Assert.Contains("\"commentCount\":0", json);
    }
}
