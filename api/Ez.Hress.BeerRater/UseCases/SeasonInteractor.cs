using Ez.Hress.BeerRater.Entities;
using Microsoft.Extensions.Logging;

namespace Ez.Hress.BeerRater.UseCases;

public class SeasonInteractor
{
    private readonly IBeerSeasonDataAccess _dataAccess;
    private readonly IBeerSeasonTypeDataAccess _typeDataAccess;
    private readonly ILogger<SeasonInteractor> _log;

    public SeasonInteractor(IBeerSeasonDataAccess dataAccess, IBeerSeasonTypeDataAccess typeDataAccess, ILogger<SeasonInteractor> log)
    {
        _dataAccess = dataAccess;
        _typeDataAccess = typeDataAccess;
        _log = log;
    }

    public async Task<Season?> GetCurrentSeasonAsync()
    {
        _log.LogInformation("[{Class}.{Method}] Getting current season", nameof(SeasonInteractor), nameof(GetCurrentSeasonAsync));

        var seasons = await _dataAccess.GetSeasonsAsync();

        // No season running: fall back to the most recently ended one.
        var current = seasons.Where(s => s.IsOpen).OrderByDescending(s => s.StartDate).FirstOrDefault()
            ?? seasons
                .OrderByDescending(s => s.EndDate)
                .ThenByDescending(s => s.StartDate)
                .FirstOrDefault();

        if (current?.TypeID != null)
            current.TypeName = await GetTypeNameAsync(current.TypeID.Value);

        return current;
    }

    // The type lives in the Hress database. If it can't be reached the season still loads,
    // without its type name.
    private async Task<string?> GetTypeNameAsync(int typeID)
    {
        try
        {
            return await _typeDataAccess.GetTypeNameAsync(typeID);
        }
        catch (Exception ex)
        {
            _log.LogError(ex, "[{Class}.{Method}] Couldn't read season type {TypeID}", nameof(SeasonInteractor), nameof(GetTypeNameAsync), typeID);
            return null;
        }
    }

    public async Task<Season> GetSeasonAsync(string seasonID)
    {
        _log.LogInformation("[{Class}.{Method}] Getting season '{SeasonID}'", nameof(SeasonInteractor), nameof(GetSeasonAsync), seasonID);

        var seasons = await _dataAccess.GetSeasonsAsync();
        var season = seasons.FirstOrDefault(s => string.Equals(s.ID, seasonID, StringComparison.Ordinal));
        if (season == null)
            throw new KeyNotFoundException($"Season '{seasonID}' not found.");

        return season;
    }

    public async Task<Season> GetOpenSeasonAsync(string seasonID)
    {
        var season = await GetSeasonAsync(seasonID);
        if (!season.IsOpen)
            throw new SeasonClosedException(seasonID);

        return season;
    }
}
