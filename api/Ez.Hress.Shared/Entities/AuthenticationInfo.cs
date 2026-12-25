namespace Ez.Hress.Shared.Entities;

public class AuthenticationInfo
{
    public AuthenticationInfo(string key, string issuer, string audience, string salt, string? authServiceKey = null)
    {
        Key = key;
        Issuer = issuer;
        Audience = audience;
        Salt = salt;
        AuthServiceKey = authServiceKey;
    }

    public string Key { get; set; }
    public string Issuer { get; set; }
    public string Audience { get; set; }
    public string Salt { get; set; }

    /// <summary>
    /// Signing key of the auth service (Hress.Auth). Its tokens are accepted alongside our own while both logins are in use.
    /// When missing, only our own tokens are accepted.
    /// </summary>
    public string? AuthServiceKey { get; set; }

    public void Validate()
    {
        if (string.IsNullOrWhiteSpace(Key))
            throw new ArgumentNullException(nameof(Key));

        if (string.IsNullOrWhiteSpace(Issuer))
            throw new ArgumentNullException(nameof(Issuer));

        if (string.IsNullOrWhiteSpace(Audience))
            throw new ArgumentNullException(nameof(Audience));

        if (string.IsNullOrEmpty(Salt))
            throw new ArgumentNullException(nameof(Salt));
    }
}
