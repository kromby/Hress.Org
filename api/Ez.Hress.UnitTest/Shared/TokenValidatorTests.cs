using Ez.Hress.Shared.Entities;
using Ez.Hress.Shared.UseCases;
using Microsoft.Extensions.Logging;
using Microsoft.IdentityModel.Tokens;
using Moq;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;

namespace Ez.Hress.UnitTest.Shared;

public class TokenValidatorTests
{
    private static readonly string AuthServiceKey = NewKey();
    private static readonly string OldKey = NewKey();

    [Fact]
    public void GetUserIdFromToken_AuthServiceKey_IsAccepted()
    {
        var result = CreateValidator().GetUserIdFromToken("token", CreateToken(AuthServiceKey));

        Assert.True(result.Item1);
        Assert.Equal(220, result.Item2);
    }

    [Fact]
    public void GetUserIdFromToken_OldOrUnknownKey_IsRefused()
    {
        var validator = CreateValidator();

        AssertRefused(validator, CreateToken(OldKey));
        AssertRefused(validator, CreateToken(NewKey()));
    }

    [Fact]
    public void GetUserIdFromToken_WrongIssuerAudienceOrExpired_IsRefused()
    {
        var validator = CreateValidator();

        AssertRefused(validator, CreateToken(AuthServiceKey, issuer: "other"));
        AssertRefused(validator, CreateToken(AuthServiceKey, audience: "other"));
        AssertRefused(validator, CreateToken(AuthServiceKey, expires: DateTime.UtcNow.AddHours(-1)));
    }

    [Fact]
    public void GetUserIdFromToken_UnsignedOrMissingExpiry_IsRefused()
    {
        var validator = CreateValidator();
        var unsignedToken = new JwtSecurityTokenHandler().WriteToken(
            new JwtSecurityToken("issuer", "audience", [new Claim("sub", "220")], expires: DateTime.UtcNow.AddDays(7)));
        var noExpiryCredentials = new SigningCredentials(new SymmetricSecurityKey(Encoding.UTF8.GetBytes(AuthServiceKey)), SecurityAlgorithms.HmacSha256);
        var noExpiryToken = new JwtSecurityTokenHandler().WriteToken(
            new JwtSecurityToken("issuer", "audience", [new Claim("sub", "220")], signingCredentials: noExpiryCredentials));

        AssertRefused(validator, unsignedToken);
        AssertRefused(validator, noExpiryToken);
        Assert.False(validator.IsValidToken(unsignedToken));
        Assert.False(validator.IsValidToken(noExpiryToken));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("not-a-number")]
    public void GetUserIdFromToken_MissingOrNonNumericSub_IsRefused(string? sub)
    {
        var validator = CreateValidator();
        var claims = sub == null ? Array.Empty<Claim>() : new[] { new Claim("sub", sub) };
        var credentials = new SigningCredentials(new SymmetricSecurityKey(Encoding.UTF8.GetBytes(AuthServiceKey)), SecurityAlgorithms.HmacSha256);
        var token = new JwtSecurityTokenHandler().WriteToken(
            new JwtSecurityToken("issuer", "audience", claims, expires: DateTime.UtcNow.AddDays(7), signingCredentials: credentials));

        AssertRefused(validator, token);
    }

    [Theory]
    [InlineData("", "something")]
    [InlineData("bearer", "something")]
    [InlineData("token", "")]
    [InlineData("token", "not-a-jwt")]
    public void GetUserIdFromToken_InvalidSchemeOrToken_IsRefused(string scheme, string token)
    {
        var result = CreateValidator().GetUserIdFromToken(scheme, token);

        Assert.False(result.Item1);
        Assert.Equal(-1, result.Item2);
    }

    [Fact]
    public void IsValidToken_AcceptsOnlyValidAuthServiceTokens()
    {
        var validator = CreateValidator();

        Assert.True(validator.IsValidToken(CreateToken(AuthServiceKey)));
        Assert.False(validator.IsValidToken(CreateToken(OldKey)));
        Assert.False(validator.IsValidToken(CreateToken(AuthServiceKey, issuer: "other")));
        Assert.False(validator.IsValidToken(CreateToken(AuthServiceKey, audience: "other")));
        Assert.False(validator.IsValidToken(CreateToken(AuthServiceKey, expires: DateTime.UtcNow.AddHours(-1))));
        Assert.False(validator.IsValidToken(""));
        Assert.False(validator.IsValidToken("garbage"));
    }

    [Theory]
    [InlineData("", "issuer", "audience")]
    [InlineData(" ", "issuer", "audience")]
    [InlineData("key", "", "audience")]
    [InlineData("key", "issuer", "")]
    public void Constructor_MissingAuthenticationInfo_Throws(string key, string issuer, string audience)
    {
        Assert.Throws<ArgumentNullException>(() =>
            new TokenValidator(new AuthenticationInfo(key, issuer, audience), Mock.Of<ILogger<TokenValidator>>()));
    }

    private static string NewKey() => RandomNumberGenerator.GetHexString(64);

    private static void AssertRefused(TokenValidator validator, string token)
    {
        var result = validator.GetUserIdFromToken("token", token);

        Assert.False(result.Item1);
        Assert.Equal(-1, result.Item2);
    }

    private static TokenValidator CreateValidator() =>
        new(new AuthenticationInfo(AuthServiceKey, "issuer", "audience"),
            Mock.Of<ILogger<TokenValidator>>());

    private static string CreateToken(string key, string issuer = "issuer", string audience = "audience", DateTime? expires = null)
    {
        var credentials = new SigningCredentials(new SymmetricSecurityKey(Encoding.UTF8.GetBytes(key)), SecurityAlgorithms.HmacSha256);
        var token = new JwtSecurityToken(issuer, audience, new[] { new Claim("sub", "220") }, expires: expires ?? DateTime.UtcNow.AddDays(7), signingCredentials: credentials);
        return new JwtSecurityTokenHandler().WriteToken(token);
    }
}
