using Ez.Hress.BeerRater.UseCases;
using Ez.Hress.Shared.UseCases;
using Microsoft.Extensions.Logging;

namespace Ez.Hress.BeerRater.DataAccess;

// The only BeerRater class that uses the Hress user store. Extracting BeerRater
// means replacing this with calls to the Hress user API.
public class HressMemberAccess : IBeerMemberDataAccess
{
    private readonly IUserDataAccess _userDataAccess;
    private readonly ILogger<HressMemberAccess> _logger;

    public HressMemberAccess(IUserDataAccess userDataAccess, ILogger<HressMemberAccess> logger)
    {
        _userDataAccess = userDataAccess;
        _logger = logger;
    }

    public async Task<string?> GetUsernameAsync(int userID)
    {
        _logger.LogInformation("[{Class}.{Method}] Get username for user {UserID}", nameof(HressMemberAccess), nameof(GetUsernameAsync), userID);

        var user = await _userDataAccess.GetUser(userID);
        return string.IsNullOrWhiteSpace(user.Username) ? null : user.Username;
    }
}
