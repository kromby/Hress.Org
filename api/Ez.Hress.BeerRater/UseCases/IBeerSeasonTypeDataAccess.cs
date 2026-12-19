namespace Ez.Hress.BeerRater.UseCases;

public interface IBeerSeasonTypeDataAccess
{
    // The name of a season type (e.g. "Jólabjór"), or null if there's no such type.
    Task<string?> GetTypeNameAsync(int typeID);
}
