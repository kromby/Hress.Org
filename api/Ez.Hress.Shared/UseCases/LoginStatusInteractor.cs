using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Logging;
using System.Security.Cryptography;
using System.Text;

namespace Ez.Hress.Shared.UseCases;

/// <summary>
/// Finds out whether a login has been ended: by "log out everywhere", a new password or a locked user.
/// The token itself doesn't show it. The auth service is asked at most once a minute per token.
/// </summary>
public class LoginStatusInteractor
{
    public static readonly TimeSpan CacheTime = TimeSpan.FromMinutes(1);

    /// <summary>The auth service needs longer than this when it hasn't been used for a while. The answer then counts from the next request.</summary>
    public static readonly TimeSpan MaximumWait = TimeSpan.FromSeconds(2);

    /// <summary>As long as a token lives. A login that has been ended stays ended, also when the auth service can't be reached later.</summary>
    private static readonly TimeSpan EndedCacheTime = TimeSpan.FromDays(7);

    private const string _class = nameof(LoginStatusInteractor);
    private readonly AuthenticationInteractor _authenticationInteractor;
    private readonly ILoginStatusDataAccess? _dataAccess;
    private readonly IMemoryCache _cache;
    private readonly ILogger<LoginStatusInteractor> _log;

    /// <param name="dataAccess">Null when the address of the auth service isn't set. No login is then seen as ended.</param>
    public LoginStatusInteractor(AuthenticationInteractor authenticationInteractor, IMemoryCache cache, ILogger<LoginStatusInteractor> log, ILoginStatusDataAccess? dataAccess = null)
    {
        _authenticationInteractor = authenticationInteractor;
        _dataAccess = dataAccess;
        _cache = cache;
        _log = log;
    }

    /// <summary>
    /// True only when the auth service says so. Without an answer the login is accepted: the token is still checked as before
    /// and lasts a week at most, and otherwise nobody could use the site while the auth service is down.
    /// </summary>
    public async Task<bool> HasEndedAsync(string token)
    {
        // The auth service doesn't know other tokens, and must not be bothered with made-up ones.
        if (_dataAccess == null || !_authenticationInteractor.IsFromAuthService(token))
            return false;

        var key = $"{_class}:{Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)))}";
        if (!_cache.TryGetValue(key, out Check? check) || check == null)
        {
            check = new Check(AskAsync(key, token), Task.Delay(MaximumWait));
            // Unless the answer is already there and is kept for longer.
            if (!check.HasEnded.IsCompletedSuccessfully || !check.HasEnded.Result)
                _cache.Set(key, check, CacheTime);
        }

        // The time counts from when the question was sent, so a slow auth service delays a user once a minute and not on every request.
        await Task.WhenAny(check.HasEnded, check.Timeout);
        return check.HasEnded.IsCompletedSuccessfully && check.HasEnded.Result;
    }

    private async Task<bool> AskAsync(string key, string token)
    {
        try
        {
            if (await _dataAccess!.IsActive(token))
                return false;

            _cache.Set(key, new Check(Task.FromResult(true), Task.CompletedTask), EndedCacheTime);
            return true;
        }
        catch (Exception ex)
        {
            _log.LogError(ex, "[{Class}.{Method}] Can't check whether a login has been ended. It is accepted for now.", _class, nameof(AskAsync));
            return false;
        }
    }

    private sealed record Check(Task<bool> HasEnded, Task Timeout);
}
