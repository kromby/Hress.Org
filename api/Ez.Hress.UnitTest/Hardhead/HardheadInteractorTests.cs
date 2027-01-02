using System;
using Ez.Hress.Hardhead.Entities;
using Ez.Hress.Hardhead.UseCases;
using Ez.Hress.Shared.Entities;
using Microsoft.Extensions.Logging;
using Moq;
using System.Collections.Generic;
using System.Threading.Tasks;
using Xunit;

namespace Ez.Hress.UnitTest.Hardhead;

public class HardheadInteractorTests
{
    private readonly Mock<IHardheadDataAccess> _hardheadDataAccess;
    private readonly Mock<ILogger<HardheadInteractor>> _log;
    private readonly HardheadInteractor _interactor;

    public HardheadInteractorTests()
    {
        _hardheadDataAccess = new Mock<IHardheadDataAccess>();
        _log = new Mock<ILogger<HardheadInteractor>>();
        _interactor = new HardheadInteractor(_hardheadDataAccess.Object, _log.Object);
    }

    [Fact]
    public async Task SaveRatingAsync_ExistingRating_UpdatesAndReturnsTrue()
    {
        // ARRANGE
        const int eventId = 42;
        const int userId = 7;
        const string typeCode = "REP_C_RTNG";
        const int rating = 4;

        _hardheadDataAccess
            .Setup(d => d.GetMyRatingAsync(eventId, userId))
            .ReturnsAsync(new Dictionary<string, int> { { typeCode, 3 } });

        _hardheadDataAccess
            .Setup(d => d.UpdateRatingAsync(eventId, userId, typeCode, rating))
            .ReturnsAsync(1);

        // ACT
        var result = await _interactor.SaveRatingAsync(eventId, userId, typeCode, rating);

        // ASSERT
        Assert.True(result);
        _hardheadDataAccess.Verify(d => d.UpdateRatingAsync(eventId, userId, typeCode, rating), Times.Once);
        _hardheadDataAccess.Verify(d => d.InsertRatingAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<string>(), It.IsAny<int>()), Times.Never);
        _hardheadDataAccess.Verify(d => d.GetGuests(It.IsAny<int>()), Times.Never);
    }

    [Fact]
    public async Task SaveRatingAsync_NewRating_UserAttended_InsertsAndReturnsTrue()
    {
        // ARRANGE
        const int eventId = 42;
        const int userId = 7;
        const string typeCode = "REP_C_MRTNG";
        const int rating = 5;

        _hardheadDataAccess
            .Setup(d => d.GetMyRatingAsync(eventId, userId))
            .ReturnsAsync(new Dictionary<string, int>()); // no existing rating

        _hardheadDataAccess
            .Setup(d => d.GetGuests(eventId))
            .ReturnsAsync(new List<UserBasicEntity> { new() { ID = userId } });

        _hardheadDataAccess
            .Setup(d => d.InsertRatingAsync(eventId, userId, typeCode, rating))
            .ReturnsAsync(1);

        // ACT
        var result = await _interactor.SaveRatingAsync(eventId, userId, typeCode, rating);

        // ASSERT
        Assert.True(result);
        _hardheadDataAccess.Verify(d => d.InsertRatingAsync(eventId, userId, typeCode, rating), Times.Once);
        _hardheadDataAccess.Verify(d => d.UpdateRatingAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<string>(), It.IsAny<int>()), Times.Never);
    }

    [Theory]
    [InlineData(0, "REP_C_RTNG")]
    [InlineData(6, "REP_C_RTNG")]
    [InlineData(-1, "REP_C_RTNG")]
    [InlineData(3, "BOGUS_CODE")]
    [InlineData(3, "")]
    public async Task SaveRatingAsync_InvalidInput_ThrowsArgumentException(int rating, string typeCode)
    {
        // ACT & ASSERT
        await Assert.ThrowsAsync<System.ArgumentException>(
            () => _interactor.SaveRatingAsync(42, 7, typeCode, rating));
    }

    [Fact]
    public async Task SaveRatingAsync_NewRating_UserDidNotAttend_ReturnsFalse()
    {
        // ARRANGE
        const int eventId = 42;
        const int userId = 7;
        const string typeCode = "REP_C_RTNG";
        const int rating = 3;

        _hardheadDataAccess
            .Setup(d => d.GetMyRatingAsync(eventId, userId))
            .ReturnsAsync(new Dictionary<string, int>());

        _hardheadDataAccess
            .Setup(d => d.GetGuests(eventId))
            .ReturnsAsync(new List<UserBasicEntity>()); // user not in guest list

        // ACT
        var result = await _interactor.SaveRatingAsync(eventId, userId, typeCode, rating);

        // ASSERT
        Assert.False(result);
        _hardheadDataAccess.Verify(d => d.InsertRatingAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<string>(), It.IsAny<int>()), Times.Never);
        _hardheadDataAccess.Verify(d => d.UpdateRatingAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<string>(), It.IsAny<int>()), Times.Never);
    }

    [Fact]
    public async Task RemoveGuestAsync_ValidInput_CallsDataAccess()
    {
        // ARRANGE
        const int hardheadId = 10;
        const int guestId = 5;
        const int userId = 1;

        _hardheadDataAccess
            .Setup(d => d.RemoveGuest(hardheadId, guestId))
            .ReturnsAsync(1);

        // ACT
        var result = await _interactor.RemoveGuestAsync(hardheadId, guestId, userId);

        // ASSERT
        Assert.Equal(1, result);
        _hardheadDataAccess.Verify(d => d.RemoveGuest(hardheadId, guestId), Times.Once);
    }

    [Fact]
    public async Task AddGuestAsync_GuestIsHost_ThrowsArgumentException()
    {
        // ARRANGE
        const int hardheadId = 10;
        const int hostId = 5;
        const int userId = 1;

        _hardheadDataAccess
            .Setup(d => d.GetHardhead(hardheadId))
            .ReturnsAsync(new HardheadNight(hardheadId, 1, new UserBasicEntity { ID = hostId }));

        // ACT & ASSERT
        await Assert.ThrowsAsync<ArgumentException>(() => _interactor.AddGuestAsync(hardheadId, hostId, userId));
        _hardheadDataAccess.Verify(d => d.AddGuest(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<int>(), It.IsAny<DateTime>()), Times.Never);
    }

    [Fact]
    public async Task GetHardheadsAsync_ByDate_IncludesGuestsFromOneBatchedCall()
    {
        // ARRANGE
        var fromDate = new DateTime(2026, 6, 1);
        var nights = new List<HardheadNight>
        {
            new(5461, 300, new UserBasicEntity { ID = 1 }),
            new(5460, 299, new UserBasicEntity { ID = 2 }),
        };
        var guest = new UserBasicEntity { ID = 7, Username = "gestur" };

        _hardheadDataAccess
            .Setup(d => d.GetHardheads(fromDate, It.IsAny<DateTime>()))
            .ReturnsAsync(nights);
        _hardheadDataAccess
            .Setup(d => d.GetGuestsForHardheads(It.IsAny<IList<int>>()))
            .ReturnsAsync(new Dictionary<int, IList<UserBasicEntity>> { { 5461, new List<UserBasicEntity> { guest } } });

        // ACT
        var result = await _interactor.GetHardheadsAsync(fromDate);

        // ASSERT
        Assert.Single(result[0].Guests!);
        Assert.Equal(7, result[0].Guests![0].ID);
        Assert.NotNull(result[1].Guests);
        Assert.Empty(result[1].Guests!);
        _hardheadDataAccess.Verify(d => d.GetGuestsForHardheads(It.Is<IList<int>>(ids => ids.Count == 2 && ids.Contains(5461) && ids.Contains(5460))), Times.Once);
        _hardheadDataAccess.Verify(d => d.GetGuests(It.IsAny<int>()), Times.Never);
    }

    [Fact]
    public async Task GetHardheadsAsync_ByParent_NoNights_SkipsGuestLookup()
    {
        // ARRANGE
        _hardheadDataAccess
            .Setup(d => d.GetHardheads(It.IsAny<int>()))
            .ReturnsAsync(new List<HardheadNight>());

        // ACT
        var result = await _interactor.GetHardheadsAsync(42);

        // ASSERT
        Assert.Empty(result);
        _hardheadDataAccess.Verify(d => d.GetGuestsForHardheads(It.IsAny<IList<int>>()), Times.Never);
    }

    [Fact]
    public async Task GetHardheadsAsync_AuthenticatedUser_BatchesRatingsAndActions()
    {
        // ARRANGE
        const int userId = 7;
        var now = DateTime.UtcNow;
        var currentAttendedNight = new HardheadNight(101, 301, new UserBasicEntity { ID = 1 }) { Date = new DateTime(now.Year, 2, 1) };
        var currentHostedNight = new HardheadNight(102, 302, new UserBasicEntity { ID = userId }) { Date = new DateTime(now.Year, 3, 1) };
        var pastNight = new HardheadNight(103, 250, new UserBasicEntity { ID = 2 }) { Date = new DateTime(now.Year - 2, 5, 1) };

        _hardheadDataAccess
            .Setup(d => d.GetHardheads(42))
            .ReturnsAsync(new List<HardheadNight> { currentAttendedNight, currentHostedNight, pastNight });

        _hardheadDataAccess
            .Setup(d => d.GetGuestsForHardheads(It.IsAny<IList<int>>()))
            .ReturnsAsync(new Dictionary<int, IList<UserBasicEntity>>
            {
                { 101, new List<UserBasicEntity> { new() { ID = userId, Username = "tester" } } }
            });

        _hardheadDataAccess
            .Setup(d => d.GetMyRatingsForHardheadsAsync(It.IsAny<IList<int>>(), userId))
            .ReturnsAsync(new Dictionary<int, IDictionary<string, int>>
            {
                { 101, new Dictionary<string, int> { { "REP_C_MRTNG", 5 } } },
                { 103, new Dictionary<string, int> { { "REP_C_RTNG", 4 } } }
            });

        _hardheadDataAccess
            .Setup(d => d.GetAverageRatingsForHardheadsAsync(It.IsAny<IList<int>>()))
            .ReturnsAsync(new Dictionary<int, IDictionary<string, RatingInfo>>
            {
                {
                    102,
                    new Dictionary<string, RatingInfo>
                    {
                        { "REP_C_RTNG", new RatingInfo("Einkunn", "REP_C_RTNG") { AverageRating = 4.2m, NumberOfRatings = 6 } }
                    }
                },
                {
                    103,
                    new Dictionary<string, RatingInfo>
                    {
                        { "REP_C_RTNG", new RatingInfo("Einkunn", "REP_C_RTNG") { AverageRating = 3.66m, NumberOfRatings = 9 } }
                    }
                }
            });

        _hardheadDataAccess
            .Setup(d => d.GetActions(102))
            .ReturnsAsync(new List<ComponentEntity>
            {
                new() { ID = 9000, Name = "Breyta", Link = new HrefEntity { Href = "/hardhead/102/edit" } }
            });

        // ACT
        var result = await _interactor.GetHardheadsAsync(42, userId);

        // ASSERT
        Assert.Equal(3, result.Count);

        // Attended current-year night: editable, has myRating, no edit action
        Assert.False(result[0].Ratings!.Readonly);
        Assert.Equal(5, result[0].Ratings!.Ratings.First(r => r.Code == "REP_C_MRTNG").MyRating);
        Assert.NotNull(result[0].Actions);
        Assert.Empty(result[0].Actions!);

        // Hosted current-year night: readonly, number of ratings only (no average), has edit action
        Assert.True(result[1].Ratings!.Readonly);
        var hostedNightRating = result[1].Ratings!.Ratings.First(r => r.Code == "REP_C_RTNG");
        Assert.Equal(6, hostedNightRating.NumberOfRatings);
        Assert.Null(hostedNightRating.AverageRating);
        Assert.Single(result[1].Actions!);
        Assert.Equal("/hardhead/102/edit", result[1].Actions![0].Link!.Href);

        // Past-year night: readonly, rounded average + number of ratings + myRating
        Assert.True(result[2].Ratings!.Readonly);
        var pastNightRating = result[2].Ratings!.Ratings.First(r => r.Code == "REP_C_RTNG");
        Assert.Equal(3.7m, pastNightRating.AverageRating);
        Assert.Equal(9, pastNightRating.NumberOfRatings);
        Assert.Equal(4, pastNightRating.MyRating);
        Assert.Empty(result[2].Actions!);

        // Batched once, never per night
        _hardheadDataAccess.Verify(d => d.GetMyRatingsForHardheadsAsync(
            It.Is<IList<int>>(ids => ids.Count == 2 && ids.Contains(101) && ids.Contains(103)), userId), Times.Once);
        _hardheadDataAccess.Verify(d => d.GetAverageRatingsForHardheadsAsync(
            It.Is<IList<int>>(ids => ids.Count == 2 && ids.Contains(102) && ids.Contains(103))), Times.Once);
        _hardheadDataAccess.Verify(d => d.GetMyRatingAsync(It.IsAny<int>(), It.IsAny<int>()), Times.Never);
        _hardheadDataAccess.Verify(d => d.GetAverageRatingAsync(It.IsAny<int>()), Times.Never);
        _hardheadDataAccess.Verify(d => d.GetGuests(It.IsAny<int>()), Times.Never);
    }

    [Fact]
    public async Task GetHardheadAsync_IncludesGuestsRatingsAndActions()
    {
        // ARRANGE
        const int nightId = 500;
        const int userId = 2630;
        var night = new HardheadNight(nightId, 150, new UserBasicEntity { ID = 10 })
        {
            Date = new DateTime(2020, 4, 1)
        };

        _hardheadDataAccess.Setup(d => d.GetHardhead(nightId)).ReturnsAsync(night);
        _hardheadDataAccess
            .Setup(d => d.GetGuestsForHardheads(It.IsAny<IList<int>>()))
            .ReturnsAsync(new Dictionary<int, IList<UserBasicEntity>>
            {
                { nightId, new List<UserBasicEntity> { new() { ID = 11, Username = "guest" } } }
            });
        _hardheadDataAccess
            .Setup(d => d.GetActions(nightId))
            .ReturnsAsync(new List<ComponentEntity>
            {
                new() { ID = 9000, Name = "Breyta", Link = new HrefEntity { Href = "/hardhead/500/edit" } }
            });

        // ACT
        var result = await _interactor.GetHardheadAsync(nightId, userId, includeDetails: true);

        // ASSERT
        Assert.Single(result.Guests!);
        Assert.NotNull(result.Ratings);
        Assert.Single(result.Actions!);
    }

    [Fact]
    public async Task GetHardheadAsync_DefaultWithoutDetails_SkipsEnrichmentQueries()
    {
        // ARRANGE
        const int nightId = 501;
        var night = new HardheadNight(nightId, 151, new UserBasicEntity { ID = 10 })
        {
            Date = new DateTime(2020, 4, 1)
        };
        _hardheadDataAccess.Setup(d => d.GetHardhead(nightId)).ReturnsAsync(night);

        // ACT
        var result = await _interactor.GetHardheadAsync(nightId);

        // ASSERT
        Assert.Equal(nightId, result.ID);
        _hardheadDataAccess.Verify(d => d.GetGuestsForHardheads(It.IsAny<IList<int>>()), Times.Never);
        _hardheadDataAccess.Verify(d => d.GetAverageRatingsForHardheadsAsync(It.IsAny<IList<int>>()), Times.Never);
    }

    [Fact]
    public async Task GetHardheadsAsync_UnauthenticatedUser_SkipsCurrentYearRatingsAndActions()
    {
        // ARRANGE
        var now = new DateTime(2026, 6, 15);
        var currentNight = new HardheadNight(201, 310, new UserBasicEntity { ID = 1 }) { Date = new DateTime(2026, 5, 1) };
        var pastNight = new HardheadNight(202, 290, new UserBasicEntity { ID = 2 }) { Date = new DateTime(2024, 5, 1) };

        _hardheadDataAccess
            .Setup(d => d.GetHardheads(42))
            .ReturnsAsync(new List<HardheadNight> { currentNight, pastNight });
        _hardheadDataAccess
            .Setup(d => d.GetAverageRatingsForHardheadsAsync(It.IsAny<IList<int>>()))
            .ReturnsAsync(new Dictionary<int, IDictionary<string, RatingInfo>>
            {
                {
                    202,
                    new Dictionary<string, RatingInfo>
                    {
                        { "REP_C_RTNG", new RatingInfo("Einkunn", "REP_C_RTNG") { AverageRating = 4.25m, NumberOfRatings = 8 } }
                    }
                }
            });

        // ACT
        var result = await _interactor.GetHardheadsAsync(42, userID: null, date: now);

        // ASSERT
        Assert.Null(result[0].Ratings);
        Assert.Null(result[0].Actions);
        Assert.NotNull(result[1].Ratings);
        Assert.True(result[1].Ratings!.Readonly);
        Assert.Equal(4.2m, result[1].Ratings!.Ratings.First(r => r.Code == "REP_C_RTNG").AverageRating);
        Assert.Null(result[1].Actions);
        _hardheadDataAccess.Verify(d => d.GetMyRatingsForHardheadsAsync(It.IsAny<IList<int>>(), It.IsAny<int>()), Times.Never);
        _hardheadDataAccess.Verify(d => d.GetAverageRatingsForHardheadsAsync(
            It.Is<IList<int>>(ids => ids.Count == 1 && ids.Contains(202))), Times.Once);
    }

    [Fact]
    public async Task GetHardheadsAsync_JanuaryRollover_TreatsPreviousYearAsCurrentRatingPeriod()
    {
        // ARRANGE
        const int userId = 7;
        var januaryDate = new DateTime(2027, 1, 10);
        var decPreviousYear = new HardheadNight(301, 320, new UserBasicEntity { ID = 1 }) { Date = new DateTime(2026, 12, 12) };

        _hardheadDataAccess
            .Setup(d => d.GetHardheads(42))
            .ReturnsAsync(new List<HardheadNight> { decPreviousYear });
        _hardheadDataAccess
            .Setup(d => d.GetGuestsForHardheads(It.IsAny<IList<int>>()))
            .ReturnsAsync(new Dictionary<int, IList<UserBasicEntity>>
            {
                { 301, new List<UserBasicEntity> { new() { ID = userId, Username = "tester" } } }
            });
        _hardheadDataAccess
            .Setup(d => d.GetMyRatingsForHardheadsAsync(It.IsAny<IList<int>>(), userId))
            .ReturnsAsync(new Dictionary<int, IDictionary<string, int>>
            {
                { 301, new Dictionary<string, int> { { "REP_C_RTNG", 5 } } }
            });

        // ACT
        var result = await _interactor.GetHardheadsAsync(42, userId, date: januaryDate);

        // ASSERT
        Assert.False(result[0].Ratings!.Readonly);
        Assert.Equal(5, result[0].Ratings!.Ratings.First(r => r.Code == "REP_C_RTNG").MyRating);
        _hardheadDataAccess.Verify(d => d.GetAverageRatingsForHardheadsAsync(It.IsAny<IList<int>>()), Times.Never);
    }
}
