using Ez.Hress.BeerRater.Entities;
using Ez.Hress.BeerRater.UseCases;
using Ez.Hress.Notifications.Entities;
using Ez.Hress.Notifications.UseCases;
using Microsoft.Extensions.Logging;
using Moq;

namespace Ez.Hress.UnitTest.BeerRater;

public class RatingInteractorTests
{
    private const string SeasonID = "jolabjor-2026";
    private const string BeerID = "b1";
    private const int UserID = 7;

    private readonly Mock<IBeerDataAccess> _beerMock;
    private readonly Mock<IBeerSeasonDataAccess> _seasonMock;
    private readonly Mock<IBeerRatingDataAccess> _ratingMock;
    private readonly Mock<IBeerMemberDataAccess> _memberMock = new();
    private readonly Mock<INotificationDataAccess> _notifications = new();
    private readonly Mock<IPushQueue> _queue = new();
    private readonly List<Notification> _saved = new();

    public RatingInteractorTests()
    {
        _beerMock = new Mock<IBeerDataAccess>();
        _seasonMock = new Mock<IBeerSeasonDataAccess>();
        _ratingMock = new Mock<IBeerRatingDataAccess>();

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
        _ratingMock.Setup(d => d.GetRatingsAsync(SeasonID)).ReturnsAsync(new List<Rating>());
        _memberMock.Setup(d => d.GetUsernameAsync(UserID)).ReturnsAsync("Jónsi");
        _notifications.Setup(n => n.SaveAsync(It.IsAny<Notification>()))
            .Callback<Notification>(n => _saved.Add(n))
            .ReturnsAsync((Notification n) => { n.ID = "saved-id"; return n; });
    }

    private RatingInteractor Arrange(TimeSpan? notifyTimeout = null)
    {
        var seasonInteractor = new SeasonInteractor(_seasonMock.Object, Mock.Of<IBeerSeasonTypeDataAccess>(), new Mock<ILogger<SeasonInteractor>>().Object);
        var beerInteractor = new BeerInteractor(_beerMock.Object, _seasonMock.Object, seasonInteractor, new Mock<ILogger<BeerInteractor>>().Object);
        var notificationInteractor = new NotificationInteractor(_notifications.Object, Mock.Of<INotificationSeenDataAccess>(),
            Mock.Of<IPushSubscriptionDataAccess>(), _queue.Object, Mock.Of<ILogger<NotificationInteractor>>());
        return new RatingInteractor(_ratingMock.Object, beerInteractor, seasonInteractor, _memberMock.Object, notificationInteractor,
            new Mock<ILogger<RatingInteractor>>().Object, notifyTimeout);
    }

    [Fact]
    public async Task Save_NewRating_Upserts()
    {
        // ARRANGE
        var interactor = Arrange();

        // ACT
        var result = await interactor.SaveRatingAsync(SeasonID, BeerID, UserID, 4);

        // ASSERT
        _ratingMock.Verify(d => d.UpsertRatingAsync(It.Is<Rating>(r =>
            r.SeasonID == SeasonID && r.BeerID == BeerID && r.UserID == UserID && r.Stars == 4)), Times.Once);
        Assert.Equal(4, result.Stars);
        Assert.Equal(result.Created, result.Updated);
        Assert.Equal(DateTimeKind.Utc, result.Created.Kind);
    }

    [Fact]
    public async Task Save_ExistingRating_KeepsCreated_UpdatesUpdatedAndStars()
    {
        // ARRANGE
        var created = new DateTime(2026, 11, 2, 20, 0, 0, DateTimeKind.Utc);
        _ratingMock.Setup(d => d.GetRatingAsync(SeasonID, BeerID, UserID)).ReturnsAsync(
            new Rating { SeasonID = SeasonID, BeerID = BeerID, UserID = UserID, Stars = 2, Created = created, Updated = created });
        var interactor = Arrange();

        // ACT
        var result = await interactor.SaveRatingAsync(SeasonID, BeerID, UserID, 5);

        // ASSERT
        Assert.Equal(5, result.Stars);
        Assert.Equal(created, result.Created);
        Assert.True(result.Updated > created);
        _ratingMock.Verify(d => d.UpsertRatingAsync(It.Is<Rating>(r => r.Stars == 5 && r.Created == created)), Times.Once);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(6)]
    [InlineData(-1)]
    public async Task Save_StarsOutOfRange_ThrowsArgument(int stars)
    {
        // ARRANGE
        var interactor = Arrange();

        // ACT & ASSERT
        await Assert.ThrowsAnyAsync<ArgumentException>(() => interactor.SaveRatingAsync(SeasonID, BeerID, UserID, stars));
        _ratingMock.Verify(d => d.UpsertRatingAsync(It.IsAny<Rating>()), Times.Never);
    }

    [Fact]
    public async Task Save_ClosedSeason_ThrowsSeasonClosed()
    {
        // ARRANGE
        _seasonMock.Setup(d => d.GetSeasonsAsync()).ReturnsAsync(new List<Season>
        {
            new() { ID = SeasonID, StartDate = new DateTime(2025, 11, 1, 0, 0, 0, DateTimeKind.Utc), EndDate = new DateTime(2026, 1, 6, 0, 0, 0, DateTimeKind.Utc) }
        });
        var interactor = Arrange();

        // ACT & ASSERT
        await Assert.ThrowsAsync<SeasonClosedException>(() => interactor.SaveRatingAsync(SeasonID, BeerID, UserID, 4));
        _ratingMock.Verify(d => d.UpsertRatingAsync(It.IsAny<Rating>()), Times.Never);
    }

    [Fact]
    public async Task Save_BeerNotInSeason_ThrowsKeyNotFound()
    {
        // ARRANGE
        var interactor = Arrange();

        // ACT & ASSERT
        await Assert.ThrowsAsync<KeyNotFoundException>(() => interactor.SaveRatingAsync(SeasonID, "old", UserID, 4));
        _ratingMock.Verify(d => d.UpsertRatingAsync(It.IsAny<Rating>()), Times.Never);
    }

    [Fact]
    public async Task Save_UnknownSeason_ThrowsKeyNotFound()
    {
        // ARRANGE
        var interactor = Arrange();

        // ACT & ASSERT
        await Assert.ThrowsAsync<KeyNotFoundException>(() => interactor.SaveRatingAsync("nope", BeerID, UserID, 4));
    }

    [Fact]
    public async Task Save_FirstRatingOfBeerInSeason_NotifiesEveryoneButRater()
    {
        // ARRANGE
        _ratingMock.Setup(d => d.GetRatingsAsync(SeasonID)).ReturnsAsync(new List<Rating>
        {
            new() { SeasonID = SeasonID, BeerID = "other", UserID = 8, Stars = 3 }
        });
        var interactor = Arrange();

        // ACT
        await interactor.SaveRatingAsync(SeasonID, BeerID, UserID, 4);

        // ASSERT
        var notification = Assert.Single(_saved);
        Assert.Equal(NotificationTypes.BeerRated, notification.Type);
        Assert.Equal("Jónsi gaf Tuborg Lille Jul fyrstu einkunn", notification.Title);
        Assert.Equal($"/beer/{BeerID}", notification.Link);
        Assert.Null(notification.RecipientUserID);
        Assert.Equal(UserID, notification.ExcludedUserID);
        Assert.DoesNotContain("4", notification.Title);
        _queue.Verify(q => q.EnqueueAsync("saved-id"), Times.Once);
    }

    [Fact]
    public async Task Save_BeerAlreadyRatedBySomeoneElse_DoesNotNotify()
    {
        // ARRANGE
        _ratingMock.Setup(d => d.GetRatingsAsync(SeasonID)).ReturnsAsync(new List<Rating>
        {
            new() { SeasonID = SeasonID, BeerID = BeerID, UserID = 8, Stars = 3 }
        });
        var interactor = Arrange();

        // ACT
        await interactor.SaveRatingAsync(SeasonID, BeerID, UserID, 4);

        // ASSERT
        Assert.Empty(_saved);
        _ratingMock.Verify(d => d.UpsertRatingAsync(It.IsAny<Rating>()), Times.Once);
    }

    [Fact]
    public async Task Save_ChangingOwnRating_DoesNotNotify()
    {
        // ARRANGE
        var created = new DateTime(2026, 11, 2, 20, 0, 0, DateTimeKind.Utc);
        _ratingMock.Setup(d => d.GetRatingAsync(SeasonID, BeerID, UserID)).ReturnsAsync(
            new Rating { SeasonID = SeasonID, BeerID = BeerID, UserID = UserID, Stars = 2, Created = created, Updated = created });
        var interactor = Arrange();

        // ACT
        await interactor.SaveRatingAsync(SeasonID, BeerID, UserID, 5);

        // ASSERT
        Assert.Empty(_saved);
        _ratingMock.Verify(d => d.GetRatingsAsync(It.IsAny<string>()), Times.Never);
    }

    [Fact]
    public async Task Save_UsernameLookupFails_StillNotifiesWithoutName()
    {
        // ARRANGE
        _memberMock.Setup(d => d.GetUsernameAsync(UserID)).ThrowsAsync(new InvalidOperationException("db down"));
        var interactor = Arrange();

        // ACT
        await interactor.SaveRatingAsync(SeasonID, BeerID, UserID, 4);

        // ASSERT
        Assert.Equal("Tuborg Lille Jul fékk fyrstu einkunn", Assert.Single(_saved).Title);
    }

    [Fact]
    public async Task Save_NotificationFails_RatingStillSaved()
    {
        // ARRANGE
        _notifications.Setup(n => n.SaveAsync(It.IsAny<Notification>())).ThrowsAsync(new InvalidOperationException("storage down"));
        var interactor = Arrange();

        // ACT
        var result = await interactor.SaveRatingAsync(SeasonID, BeerID, UserID, 4);

        // ASSERT
        Assert.Equal(4, result.Stars);
        _ratingMock.Verify(d => d.UpsertRatingAsync(It.IsAny<Rating>()), Times.Once);
    }

    [Fact]
    public async Task Save_NotificationTooSlow_RatingStillReturned()
    {
        // ARRANGE
        _notifications.Setup(n => n.SaveAsync(It.IsAny<Notification>()))
            .Returns(async (Notification n) => { await Task.Delay(TimeSpan.FromSeconds(5)); return n; });
        var interactor = Arrange(TimeSpan.FromMilliseconds(50));

        // ACT
        var result = await interactor.SaveRatingAsync(SeasonID, BeerID, UserID, 4);

        // ASSERT
        Assert.Equal(4, result.Stars);
    }
}
