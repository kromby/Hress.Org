using Ez.Hress.BeerRater.Entities;
using Ez.Hress.BeerRater.UseCases;
using Microsoft.Extensions.Logging;
using Moq;

namespace Ez.Hress.UnitTest.BeerRater;

public class RankingInteractorTests
{
    private const string SeasonID = "jolabjor-2026";
    private const int XmasType = 232;

    private readonly Mock<IBeerSeasonDataAccess> _seasonMock = new();
    private readonly Mock<IBeerDataAccess> _beerMock = new();
    private readonly Mock<IBeerRatingDataAccess> _ratingMock = new();
    private readonly List<Season> _seasons = new()
    {
        NewSeason(SeasonID, 2026, open: true, XmasType)
    };

    public RankingInteractorTests()
    {
        _seasonMock.Setup(d => d.GetSeasonsAsync()).ReturnsAsync(() => _seasons);
        _beerMock.Setup(d => d.GetBeersAsync()).ReturnsAsync(new List<Beer>
        {
            NewBeer("a"), NewBeer("b"), NewBeer("c"), NewBeer("d"), NewBeer("e"),
        });
        _ratingMock.Setup(d => d.GetRatingsAsync(It.IsAny<string>())).ReturnsAsync(new List<Rating>());
    }

    private static Season NewSeason(string id, int year, bool open, int? typeID) => new()
    {
        ID = id,
        Name = $"Jólabjór {year}",
        TypeID = typeID,
        StartDate = new DateTime(year, 11, 1, 0, 0, 0, DateTimeKind.Utc),
        EndDate = open ? null : new DateTime(year + 1, 1, 6, 0, 0, 0, DateTimeKind.Utc),
    };

    private static Beer NewBeer(string id) => new() { ID = id, Name = $"Beer {id}", Producer = "Ölgerðin", Country = "Ísland" };

    // One rating per star value given, each from a different user.
    private static IEnumerable<Rating> Rated(string seasonID, string beerID, params int[] stars) =>
        stars.Select((s, i) => new Rating { SeasonID = seasonID, BeerID = beerID, UserID = i + 1, Stars = s });

    private void GiveRatings(string seasonID, params IEnumerable<Rating>[] ratings) =>
        _ratingMock.Setup(d => d.GetRatingsAsync(seasonID)).ReturnsAsync(ratings.SelectMany(r => r).ToList());

    private RankingInteractor Arrange()
    {
        var seasonInteractor = new SeasonInteractor(_seasonMock.Object, Mock.Of<IBeerSeasonTypeDataAccess>(), Mock.Of<ILogger<SeasonInteractor>>());
        return new RankingInteractor(seasonInteractor, _seasonMock.Object, _beerMock.Object, _ratingMock.Object, Mock.Of<ILogger<RankingInteractor>>());
    }

    [Fact]
    public void Rank_ByAverage_ThenMoreRatings_LeavesOutFewerThanThree()
    {
        // ARRANGE - a: 4.0 (3), b: 4.0 (4), c: 4.3 (3), d: 5.0 (2, not ranked).
        var ratings = Rated(SeasonID, "a", 4, 4, 4)
            .Concat(Rated(SeasonID, "b", 4, 4, 4, 4))
            .Concat(Rated(SeasonID, "c", 5, 4, 4))
            .Concat(Rated(SeasonID, "d", 5, 5));

        // ACT
        var ranked = RankingInteractor.Rank(ratings);

        // ASSERT
        Assert.Equal(new[] { "c", "b", "a" }, ranked.Select(r => r.BeerID));
        Assert.Equal(4.3, ranked[0].Average);
        Assert.Equal(4, ranked[1].RatingCount);
    }

    [Fact]
    public void Rank_TiesOnTheRoundedAverage()
    {
        // ARRANGE - a: 11/3 = 3.67, rounded to 3.7 (3 ratings). b: 37/10 = 3.7 (10 ratings).
        var ratings = Rated(SeasonID, "a", 4, 4, 3)
            .Concat(Rated(SeasonID, "b", 4, 4, 4, 4, 4, 4, 4, 3, 3, 3));

        // ACT
        var ranked = RankingInteractor.Rank(ratings);

        // ASSERT - both are 3.7, so the beer with more ratings wins.
        Assert.All(ranked, r => Assert.Equal(3.7, r.Average));
        Assert.Equal(new[] { "b", "a" }, ranked.Select(r => r.BeerID));
    }

    [Fact]
    public async Task TopBeer_FewerThanThreeRankedBeers_ReturnsNull()
    {
        // ARRANGE - only two beers have three ratings.
        GiveRatings(SeasonID, Rated(SeasonID, "a", 5, 5, 5), Rated(SeasonID, "b", 4, 4, 4), Rated(SeasonID, "c", 3, 3));
        var interactor = Arrange();

        // ACT
        var top = await interactor.GetTopBeerAsync(SeasonID);

        // ASSERT
        Assert.Null(top);
    }

    [Fact]
    public async Task TopBeer_ThreeRankedBeers_ReturnsBestWithBeer()
    {
        // ARRANGE
        GiveRatings(SeasonID, Rated(SeasonID, "a", 3, 3, 3), Rated(SeasonID, "b", 5, 4, 4), Rated(SeasonID, "c", 4, 4, 4), Rated(SeasonID, "d", 5, 5));
        var interactor = Arrange();

        // ACT
        var top = await interactor.GetTopBeerAsync(SeasonID);

        // ASSERT
        Assert.NotNull(top);
        Assert.Equal("b", top.Beer.ID);
        Assert.Equal("Beer b", top.Beer.Name);
        Assert.Equal(4.3, top.Average);
        Assert.Equal(3, top.RatingCount);
    }

    [Fact]
    public async Task TopBeer_RemovedBeer_IsSkipped()
    {
        // ARRANGE - "gone" ranks first but is no longer in the catalog.
        GiveRatings(SeasonID, Rated(SeasonID, "gone", 5, 5, 5), Rated(SeasonID, "a", 4, 4, 4), Rated(SeasonID, "b", 3, 3, 3));
        var interactor = Arrange();

        // ACT
        var top = await interactor.GetTopBeerAsync(SeasonID);

        // ASSERT
        Assert.NotNull(top);
        Assert.Equal("a", top.Beer.ID);
    }

    [Fact]
    public async Task TopBeer_UnknownSeason_Throws()
    {
        // ARRANGE
        var interactor = Arrange();

        // ACT & ASSERT
        await Assert.ThrowsAsync<KeyNotFoundException>(() => interactor.GetTopBeerAsync("nope"));
    }

    [Fact]
    public async Task Winners_EarlierClosedSeasonsOfSameType_NewestFirst()
    {
        // ARRANGE
        _seasons.Add(NewSeason("jolabjor-2024", 2024, open: false, XmasType));
        _seasons.Add(NewSeason("jolabjor-2025", 2025, open: false, XmasType));
        _seasons.Add(NewSeason("paskabjor-2025", 2025, open: false, typeID: 999));
        _seasons.Add(NewSeason("jolabjor-2027", 2027, open: false, XmasType));
        GiveRatings("jolabjor-2024", Rated("jolabjor-2024", "a", 4, 4, 4));
        GiveRatings("jolabjor-2025", Rated("jolabjor-2025", "b", 5, 5, 4), Rated("jolabjor-2025", "c", 5, 5));
        GiveRatings("paskabjor-2025", Rated("paskabjor-2025", "d", 5, 5, 5));
        GiveRatings("jolabjor-2027", Rated("jolabjor-2027", "e", 5, 5, 5));
        var interactor = Arrange();

        // ACT
        var winners = await interactor.GetWinnersAsync(SeasonID);

        // ASSERT - other types, later seasons and the season itself are left out.
        Assert.Equal(new[] { "jolabjor-2025", "jolabjor-2024" }, winners.Select(w => w.SeasonID));
        Assert.Equal(2025, winners[0].Year);
        Assert.Equal("Jólabjór 2025", winners[0].SeasonName);
        Assert.Equal("b", winners[0].Winner.Beer.ID);
        Assert.Equal(4.7, winners[0].Winner.Average);
        Assert.Equal("a", winners[1].Winner.Beer.ID);
    }

    [Fact]
    public async Task Winners_SeasonWithoutRankedBeer_IsLeftOut()
    {
        // ARRANGE - no beer got three ratings in 2025.
        _seasons.Add(NewSeason("jolabjor-2025", 2025, open: false, XmasType));
        GiveRatings("jolabjor-2025", Rated("jolabjor-2025", "a", 5, 5));
        var interactor = Arrange();

        // ACT
        var winners = await interactor.GetWinnersAsync(SeasonID);

        // ASSERT
        Assert.Empty(winners);
    }

    [Fact]
    public async Task Winners_SeasonWithoutType_IsEmpty()
    {
        // ARRANGE
        _seasons.Clear();
        _seasons.Add(NewSeason(SeasonID, 2026, open: true, typeID: null));
        _seasons.Add(NewSeason("old", 2025, open: false, typeID: null));
        GiveRatings("old", Rated("old", "a", 5, 5, 5));
        var interactor = Arrange();

        // ACT
        var winners = await interactor.GetWinnersAsync(SeasonID);

        // ASSERT
        Assert.Empty(winners);
    }

    private static BeerSummary Summary(string id, string name, double? average, int ratingCount, int? rank = null) => new(
        new Beer { ID = id, Name = name, Producer = "Ölgerðin", Country = "Ísland" })
    {
        Average = average,
        RatingCount = ratingCount,
        Rank = rank,
    };

    [Fact]
    public void RankSummaries_ByAverageThenCount()
    {
        // ARRANGE - A 4.4/8, B 3.8/6, C 3.8/9 → order A, C, B with ranks 1, 2, 3.
        var summaries = new[]
        {
            Summary("b", "B", average: 3.8, ratingCount: 6),
            Summary("a", "A", average: 4.4, ratingCount: 8),
            Summary("c", "C", average: 3.8, ratingCount: 9),
        };

        // ACT
        var ranked = RankingInteractor.Rank(summaries);

        // ASSERT
        Assert.Equal(new[] { "a", "c", "b" }, ranked.Select(s => s.Beer.ID));
        Assert.Equal(new int?[] { 1, 2, 3 }, ranked.Select(s => s.Rank));
    }

    [Fact]
    public void RankSummaries_EqualAverageAndCount_ShareRank()
    {
        // ARRANGE - A and B tie on both average and count, so they share rank 1; C gets rank 3.
        var summaries = new[]
        {
            Summary("c", "C", average: 3.0, ratingCount: 5),
            Summary("b", "Ölvisholt", average: 4.0, ratingCount: 3),
            Summary("a", "Egils", average: 4.0, ratingCount: 3),
        };

        // ACT
        var ranked = RankingInteractor.Rank(summaries);

        // ASSERT - tied beers sort alphabetically in Icelandic ("Egils" before "Ölvisholt").
        Assert.Equal(new[] { "a", "b", "c" }, ranked.Select(s => s.Beer.ID));
        Assert.Equal(new int?[] { 1, 1, 3 }, ranked.Select(s => s.Rank));
    }

    [Fact]
    public void RankSummaries_FewerThanThreeRatings_UnrankedAfterRanked_ByName()
    {
        // ARRANGE - D has 5.0 but only 2 ratings, so it belongs after ranked beers, sorted by Icelandic name.
        var summaries = new[]
        {
            Summary("d", "Tuborg", average: 5.0, ratingCount: 2, rank: 99),
            Summary("o", "Ölvisholt", average: null, ratingCount: 1),
            Summary("e", "Egils", average: null, ratingCount: 0),
            Summary("a", "Kaldi", average: 3.5, ratingCount: 3),
        };

        // ACT
        var ranked = RankingInteractor.Rank(summaries);

        // ASSERT
        Assert.Equal(new[] { "a", "e", "d", "o" }, ranked.Select(s => s.Beer.ID));
        Assert.Equal(new int?[] { 1, null, null, null }, ranked.Select(s => s.Rank));
    }

    [Fact]
    public void RankSummaries_NoRatings_AllUnranked()
    {
        // ARRANGE
        var summaries = new[]
        {
            Summary("b", "Tuborg", average: null, ratingCount: 0),
            Summary("a", "Egils", average: null, ratingCount: 0),
        };

        // ACT
        var ranked = RankingInteractor.Rank(summaries);

        // ASSERT
        Assert.Equal(new[] { "a", "b" }, ranked.Select(s => s.Beer.ID));
        Assert.All(ranked, s => Assert.Null(s.Rank));
    }

    [Fact]
    public async Task TopBeer_FullTie_MatchesFirstLeaderboardRow()
    {
        // ARRANGE - ID "a" ("Ölvisholt") sorts before ID "b" ("Egils") by ID,
        // but "Egils" sorts before "Ölvisholt" in Icelandic. Both tie at 4.0 (3 ratings).
        var beers = new List<Beer>
        {
            new() { ID = "a", Name = "Ölvisholt", Producer = "Ölvisholt", Country = "Ísland" },
            new() { ID = "b", Name = "Egils", Producer = "Ölgerðin", Country = "Ísland" },
            new() { ID = "c", Name = "Kaldi", Producer = "Bruggsmiðjan", Country = "Ísland" },
        };
        _beerMock.Setup(d => d.GetBeersAsync()).ReturnsAsync(beers);
        GiveRatings(
            SeasonID,
            Rated(SeasonID, "a", 4, 4, 4),
            Rated(SeasonID, "b", 4, 4, 4),
            Rated(SeasonID, "c", 3, 3, 3));
        var interactor = Arrange();

        // ACT
        var top = await interactor.GetTopBeerAsync(SeasonID);
        var leaderboard = RankingInteractor.Rank(new[]
        {
            new BeerSummary(beers[0]) { Average = 4.0, RatingCount = 3 },
            new BeerSummary(beers[1]) { Average = 4.0, RatingCount = 3 },
            new BeerSummary(beers[2]) { Average = 3.0, RatingCount = 3 },
        });

        // ASSERT - sidebar "Efstur í ár" and the leaderboard pick the exact same beer first.
        Assert.NotNull(top);
        Assert.Equal("b", leaderboard[0].Beer.ID);
        Assert.Equal(leaderboard[0].Beer.ID, top.Beer.ID);
    }
}
