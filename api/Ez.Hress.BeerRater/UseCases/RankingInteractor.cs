using Ez.Hress.BeerRater.Entities;
using Microsoft.Extensions.Logging;

namespace Ez.Hress.BeerRater.UseCases;

// Ranks a season's beers by their average rating. The leaderboard rules live here so the
// top beer, the winners of earlier seasons and later the leaderboard all rank the same way.
public class RankingInteractor
{
    // A beer needs this many ratings to be ranked.
    public const int MinRatings = 3;

    // The season's top beer is shown once this many beers are ranked.
    public const int MinRankedBeersForTop = 3;

    private readonly SeasonInteractor _seasonInteractor;
    private readonly IBeerSeasonDataAccess _seasonDataAccess;
    private readonly IBeerDataAccess _beerDataAccess;
    private readonly IBeerRatingDataAccess _ratingDataAccess;
    private readonly ILogger<RankingInteractor> _log;

    public RankingInteractor(SeasonInteractor seasonInteractor, IBeerSeasonDataAccess seasonDataAccess, IBeerDataAccess beerDataAccess,
        IBeerRatingDataAccess ratingDataAccess, ILogger<RankingInteractor> log)
    {
        _seasonInteractor = seasonInteractor;
        _seasonDataAccess = seasonDataAccess;
        _beerDataAccess = beerDataAccess;
        _ratingDataAccess = ratingDataAccess;
        _log = log;
    }

    // The average stars of a beer's ratings, rounded to one decimal as the leaderboard shows it.
    public static double Average(IEnumerable<Rating> ratings) =>
        Math.Round(ratings.Average(r => r.Stars), 1, MidpointRounding.AwayFromZero);

    // The ranked beers of a season, best first: by average (one decimal), then by more ratings.
    // Beers with fewer than MinRatings ratings are left out.
    public static IList<(string BeerID, double Average, int RatingCount)> Rank(IEnumerable<Rating> ratings) =>
        ratings
            .GroupBy(r => r.BeerID, StringComparer.Ordinal)
            .Select(g => (BeerID: g.Key, Average: Average(g), RatingCount: g.Count()))
            .Where(b => b.RatingCount >= MinRatings)
            .OrderByDescending(b => b.Average)
            .ThenByDescending(b => b.RatingCount)
            .ThenBy(b => b.BeerID, StringComparer.Ordinal)
            .ToList();

    // The season's top beer, or null until MinRankedBeersForTop beers are ranked.
    public async Task<RankedBeer?> GetTopBeerAsync(string seasonID)
    {
        _log.LogInformation("[{Class}.{Method}] Getting top beer of season '{SeasonID}'", nameof(RankingInteractor), nameof(GetTopBeerAsync), seasonID);

        // Throws KeyNotFoundException for an unknown season.
        await _seasonInteractor.GetSeasonAsync(seasonID);

        var ranked = Rank(await _ratingDataAccess.GetRatingsAsync(seasonID));
        if (ranked.Count < MinRankedBeersForTop)
            return null;

        return FirstExisting(ranked, await GetBeersByIDAsync());
    }

    // The winners of the earlier seasons of the same type as this one, newest first. Empty if
    // the season has no type. A season where no beer got MinRatings ratings has no winner.
    public async Task<IList<SeasonWinner>> GetWinnersAsync(string seasonID)
    {
        _log.LogInformation("[{Class}.{Method}] Getting winners before season '{SeasonID}'", nameof(RankingInteractor), nameof(GetWinnersAsync), seasonID);

        var season = await _seasonInteractor.GetSeasonAsync(seasonID);
        if (season.TypeID == null)
            return new List<SeasonWinner>();

        var earlier = (await _seasonDataAccess.GetSeasonsAsync())
            .Where(s => s.TypeID == season.TypeID && !s.IsOpen && s.StartDate < season.StartDate)
            .OrderByDescending(s => s.StartDate)
            .ToList();
        if (earlier.Count == 0)
            return new List<SeasonWinner>();

        var beers = await GetBeersByIDAsync();
        var winners = new List<SeasonWinner>();
        foreach (var past in earlier)
        {
            var winner = FirstExisting(Rank(await _ratingDataAccess.GetRatingsAsync(past.ID)), beers);
            if (winner != null)
                winners.Add(new SeasonWinner(past, winner));
        }

        return winners;
    }

    private async Task<IDictionary<string, Beer>> GetBeersByIDAsync() =>
        (await _beerDataAccess.GetBeersAsync()).ToDictionary(b => b.ID, StringComparer.Ordinal);

    // A rating whose beer has been removed is skipped.
    private static RankedBeer? FirstExisting(IEnumerable<(string BeerID, double Average, int RatingCount)> ranked, IDictionary<string, Beer> beers)
    {
        foreach (var (beerID, average, ratingCount) in ranked)
        {
            if (beers.TryGetValue(beerID, out var beer))
                return new RankedBeer(beer, average, ratingCount);
        }

        return null;
    }
}
