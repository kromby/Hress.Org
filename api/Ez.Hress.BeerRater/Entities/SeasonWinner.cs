namespace Ez.Hress.BeerRater.Entities;

// The top beer of a season that has ended.
public class SeasonWinner
{
    public SeasonWinner(Season season, RankedBeer winner)
    {
        SeasonID = season.ID;
        SeasonName = season.Name;
        Year = season.StartDate.Year;
        Winner = winner;
    }

    public string SeasonID { get; set; }

    public string SeasonName { get; set; }

    // The year the season started.
    public int Year { get; set; }

    public RankedBeer Winner { get; set; }
}
