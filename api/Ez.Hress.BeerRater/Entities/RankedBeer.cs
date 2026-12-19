namespace Ez.Hress.BeerRater.Entities;

// A beer with its average rating in a season, for the top beer and the winners.
public class RankedBeer
{
    public RankedBeer(Beer beer, double average, int ratingCount)
    {
        Beer = beer;
        Average = average;
        RatingCount = ratingCount;
    }

    public Beer Beer { get; set; }

    // The average stars, rounded to one decimal.
    public double Average { get; set; }

    public int RatingCount { get; set; }
}
