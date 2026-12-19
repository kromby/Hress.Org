using Ez.Hress.BeerRater.UseCases;
using Ez.Hress.Shared.UseCases;
using Microsoft.Extensions.Logging;

namespace Ez.Hress.BeerRater.DataAccess;

// The only BeerRater class that reads the Hress type table (gen_Type). Extracting BeerRater
// means storing the season types elsewhere.
public class HressTypeAccess : IBeerSeasonTypeDataAccess
{
    private readonly ITypeInteractor _typeInteractor;
    private readonly ILogger<HressTypeAccess> _log;

    public HressTypeAccess(ITypeInteractor typeInteractor, ILogger<HressTypeAccess> log)
    {
        _typeInteractor = typeInteractor;
        _log = log;
    }

    public async Task<string?> GetTypeNameAsync(int typeID)
    {
        _log.LogInformation("[{Class}.{Method}] Get name of type {TypeID}", nameof(HressTypeAccess), nameof(GetTypeNameAsync), typeID);

        var types = await _typeInteractor.GetEzTypes();
        var type = types.FirstOrDefault(t => t.ID == typeID);
        return string.IsNullOrWhiteSpace(type?.Name) ? null : type.Name;
    }
}
