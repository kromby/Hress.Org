using Ez.Hress.Shared.Entities;
using Microsoft.Extensions.Logging;
using Microsoft.IdentityModel.Tokens;
using System.Globalization;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;

namespace Ez.Hress.Shared.UseCases;

public class TokenValidator
{
    private const string _class = nameof(TokenValidator);
    private readonly TokenValidationParameters _validationParameters;
    private readonly ILogger<TokenValidator> _log;

    public TokenValidator(AuthenticationInfo authenticationInfo, ILogger<TokenValidator> log)
    {
        if (authenticationInfo == null)
            throw new ArgumentNullException(nameof(authenticationInfo));

        authenticationInfo.Validate();

        _log = log;
        _validationParameters = new TokenValidationParameters
        {
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(authenticationInfo.Key)),
            ValidateIssuer = true,
            ValidIssuer = authenticationInfo.Issuer,
            ValidateAudience = true,
            ValidAudience = authenticationInfo.Audience,
            ValidateLifetime = true
        };
    }

    public Tuple<bool, int> GetUserIdFromToken(string scheme, string value)
    {
        if (string.IsNullOrWhiteSpace(scheme) || string.IsNullOrWhiteSpace(value))
        {
            _log.LogInformation("[{Class}.{Method}] Scheme or token value is missing. Scheme: '{Scheme}'", _class, nameof(GetUserIdFromToken), scheme);
            return new Tuple<bool, int>(false, -1);
        }

        if (scheme.Trim().ToLower(CultureInfo.InvariantCulture) != "token")
        {
            _log.LogInformation("[{Class}.{Method}] Scheme is not token. Scheme: '{Scheme}'", _class, nameof(GetUserIdFromToken), scheme);
            return new Tuple<bool, int>(false, -1);
        }

        try
        {
            var userIdString = ValidateAndReadUserId(value);
            if (string.IsNullOrWhiteSpace(userIdString))
            {
                _log.LogInformation("[{Class}.{Method}] UserId is missing.", _class, nameof(GetUserIdFromToken));
                return new Tuple<bool, int>(false, -1);
            }

            if (!int.TryParse(userIdString, NumberStyles.Integer, CultureInfo.InvariantCulture, out var userId))
            {
                _log.LogInformation("[{Class}.{Method}] UserId is not a valid integer.", _class, nameof(GetUserIdFromToken));
                return new Tuple<bool, int>(false, -1);
            }

            return new Tuple<bool, int>(true, userId);
        }
        catch (SecurityTokenExpiredException ex)
        {
            _log.LogInformation(ex, "[{Class}.{Method}] Token expired.", _class, nameof(GetUserIdFromToken));
            return new Tuple<bool, int>(false, -1);
        }
        catch (Exception ex)
        {
            _log.LogError(ex, "[{Class}.{Method}] Error validating token.", _class, nameof(GetUserIdFromToken));
            return new Tuple<bool, int>(false, -1);
        }
    }

    /// <summary>True for a valid, non-expired token signed by the auth service.</summary>
    public bool IsValidToken(string token)
    {
        if (string.IsNullOrWhiteSpace(token))
            return false;

        try
        {
            new JwtSecurityTokenHandler().ValidateToken(token, _validationParameters, out _);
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

    private string ValidateAndReadUserId(string token)
    {
        _log.LogInformation("[{Class}.{Method}] Validating token.", _class, nameof(ValidateAndReadUserId));
        var handler = new JwtSecurityTokenHandler();

        if (handler.ValidateToken(token, _validationParameters, out _).Identity is not ClaimsIdentity identity)
        {
            throw new SystemException("Identity is not valid.");
        }

        return identity.Claims.FirstOrDefault(c => c.Type == ClaimTypes.NameIdentifier)?.Value ?? string.Empty;
    }
}
