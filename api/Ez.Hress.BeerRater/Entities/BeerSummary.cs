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

    // How many members have rated the beer in the season.
    public int RatingCount { get; set; }

    // The average stars of everyone who rated the beer in the season, rounded to one decimal.
    // Null until the beer has RankingInteractor.MinRatings ratings, so one or two ratings don't
    // give away who gave what.
    public double? Average { get; set; }

    // How many chat messages there are about the beer in the season.
    public int MessageCount { get; set; }
}
