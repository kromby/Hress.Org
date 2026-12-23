namespace Ez.Hress.BeerRater.Entities;

public class BeerSummary
{
    public BeerSummary(Beer beer)
    {
        Beer = beer;
    }

    public Beer Beer { get; set; }

    // The calling user's stars for this beer in the season, or null if they haven't rated it.
    public int? MyRating { get; set; }

    // When the calling user last rated this beer in the season (UTC), or null if they haven't rated it.
    public DateTime? MyRatedAt { get; set; }

    // How many members have rated the beer in the season.
    public int RatingCount { get; set; }

    // The average stars of everyone who rated the beer in the season, rounded to one decimal.
    // Null until the beer has RankingInteractor.MinRatings ratings, so one or two ratings don't
    // give away who gave what.
    public double? Average { get; set; }

    // The beer's 1-based place on the season leaderboard (equal averages and rating counts share
    // a rank: 1, 1, 3), or null until the beer has RankingInteractor.MinRatings ratings.
    public int? Rank { get; set; }

    // How many chat messages there are about the beer in the season.
    public int MessageCount { get; set; }
}
