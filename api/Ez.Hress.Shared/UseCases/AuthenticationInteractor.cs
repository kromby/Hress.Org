using Ez.Hress.Shared.Entities;
using Microsoft.Extensions.Logging;
using Microsoft.IdentityModel.Tokens;
using System.Globalization;
//using System.IdentityModel.Tokens;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;

namespace Ez.Hress.Shared.UseCases;

public class AuthenticationInteractor
{
    private const string _class = nameof(AuthenticationInteractor);
    private readonly AuthenticationInfo _authenticationInfo;
    private readonly IAuthenticationDataAccess _authenticationDataAccess;
    private readonly ILogger<AuthenticationInteractor> _log;
    

    public AuthenticationInteractor(AuthenticationInfo authenticationInfo, IAuthenticationDataAccess authenticationDataAccess, ILogger<AuthenticationInteractor> log)
    {
        if (authenticationInfo == null)
            throw new ArgumentNullException(nameof(authenticationInfo));

        authenticationInfo.Validate();

        _authenticationInfo = authenticationInfo;
        _authenticationDataAccess = authenticationDataAccess;
        _log = log;
    }

    public Tuple<bool, int> GetUserIdFromToken(string scheme, string value)
    {
        if (string.IsNullOrWhiteSpace(scheme) || string.IsNullOrWhiteSpace(value))
        {
            _log.LogInformation("[{Class}] Scheme or token value is missing. Scheme: '{Scheme}'", _class, scheme);
            return new Tuple<bool, int>(false, -1);
        }

        if (scheme.Trim().ToLower(CultureInfo.InvariantCulture) != "token")
        {
            _log.LogInformation("[{Class}] Scheme is not token. Scheme: '{Scheme}'", _class, scheme);
            return new Tuple<bool, int>(false, -1);
        }

        try
        {
            var userIdString = DecryptToken(value);
            if (string.IsNullOrWhiteSpace(userIdString))
            {
                _log.LogInformation("[{Class}] UserId is missing. userIdString: '{userIdString}'", _class, userIdString);
                return new Tuple<bool, int>(false, -1);
            }

            // skipcq: CS-R1004
            return new Tuple<bool, int>(true, int.Parse(userIdString, CultureInfo.CurrentCulture));
        }
        catch (Exception ex)
        {
            _log.LogError(ex, "[{Class}] Error in GetUserIdFromToken(..)", _class);
            return new Tuple<bool, int>(false, -1);
        }
    }

    public async Task<string> CreateMagicCodeAsync(int userID)
    {
        if(userID <= 0)
            throw new ArgumentException("UserID must be greater than 0", nameof(userID));

        var code = Guid.NewGuid().ToString("N");
        int affected = await _authenticationDataAccess.SaveMagicCode(userID, code, DateTime.UtcNow.AddSeconds(60));
        if (affected == 0)
            throw new SystemException("Creating magic code failed");
        return code;
    }

    /// <summary>True for a valid token signed by the auth service, and not one from our own login before #853.</summary>
    public bool IsFromAuthService(string token)
    {
        if (string.IsNullOrWhiteSpace(_authenticationInfo.AuthServiceKey))
            return false;

        try
        {
            new JwtSecurityTokenHandler().ValidateToken(token, CreateValidations([_authenticationInfo.AuthServiceKey]), out _);
            return true;
        }
        catch (SecurityTokenException)
        {
            return false;
        }
        catch (ArgumentException)
        {
            // Not a token at all.
            return false;
        }
    }

    private TokenValidationParameters CreateValidations(IEnumerable<string> keys) => new()
    {
        ValidateIssuerSigningKey = true,
        IssuerSigningKeys = keys.Select(k => new SymmetricSecurityKey(Encoding.UTF8.GetBytes(k))),
        ValidateIssuer = true,
        ValidIssuer = _authenticationInfo.Issuer,
        ValidateAudience = true,
        ValidAudience = _authenticationInfo.Audience
    };

    private string DecryptToken(string token)
    {
        _log.LogInformation($"[{nameof(AuthenticationInteractor)}] Starting DecryptToken(..)");
        var securityKeys = new List<string> { _authenticationInfo.Key };
        if (!string.IsNullOrWhiteSpace(_authenticationInfo.AuthServiceKey))
            securityKeys.Add(_authenticationInfo.AuthServiceKey);

        var handler = new JwtSecurityTokenHandler();

        try
        {
            if (handler.ValidateToken(token, CreateValidations(securityKeys), out var tokenSecure).Identity is not ClaimsIdentity identity)
            {
                throw new SystemException("boom - Identity is not valid");
            }
            return identity.Claims.First(c => c.Type == ClaimTypes.NameIdentifier).Value;
        }
        catch (SecurityTokenExpiredException steeex)
        {
            _log.LogError(steeex, $"[{nameof(AuthenticationInteractor)}] Token expired");
            return string.Empty;
        }
    }
}
