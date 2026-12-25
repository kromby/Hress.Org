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

public class AuthenticationInteractorTokenTests
{
    private static readonly string OwnKey = NewKey();
    private static readonly string AuthServiceKey = NewKey();
    private static readonly string UnknownKey = NewKey();

    public static TheoryData<string> AcceptedKeys => new() { OwnKey, AuthServiceKey };

    [Theory]
    [MemberData(nameof(AcceptedKeys))]
    public void GetUserIdFromToken_KeyIsAccepted(string signingKey)
    {
        var result = CreateInteractor(AuthServiceKey).GetUserIdFromToken("token", CreateToken(signingKey));

        Assert.True(result.Item1);
        Assert.Equal(220, result.Item2);
    }

    [Fact]
    public void GetUserIdFromToken_UnknownKey_IsRefused()
    {
        AssertRefused(CreateInteractor(AuthServiceKey), CreateToken(UnknownKey));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData(" ")]
    public void GetUserIdFromToken_NoAuthServiceKey_AcceptsOnlyOwnTokens(string? authServiceKey)
    {
        var interactor = CreateInteractor(authServiceKey);

        Assert.True(interactor.GetUserIdFromToken("token", CreateToken(OwnKey)).Item1);
        AssertRefused(interactor, CreateToken(AuthServiceKey));
    }

    [Theory]
    [MemberData(nameof(AcceptedKeys))]
    public void GetUserIdFromToken_WrongIssuerAudienceOrExpired_IsRefused(string signingKey)
    {
        var interactor = CreateInteractor(AuthServiceKey);

        AssertRefused(interactor, CreateToken(signingKey, issuer: "other"));
        AssertRefused(interactor, CreateToken(signingKey, audience: "other"));
        AssertRefused(interactor, CreateToken(signingKey, expires: DateTime.UtcNow.AddHours(-1)));
    }

    [Fact]
    public async Task LoginAsync_StillSignsWithOwnKey()
    {
        var dataAccess = new Mock<IAuthenticationDataAccess>();
        dataAccess.Setup(x => x.GetUserID("username", It.IsAny<string>())).ReturnsAsync(220);

        var token = await CreateInteractor(AuthServiceKey, dataAccess).LoginAsync("username", "password", "127.0.0.1");

        Assert.True(CreateInteractor(null).GetUserIdFromToken("token", token).Item1);
    }

    private static string NewKey() => RandomNumberGenerator.GetHexString(64);

    private static void AssertRefused(AuthenticationInteractor interactor, string token)
    {
        var result = interactor.GetUserIdFromToken("token", token);

        Assert.False(result.Item1);
        Assert.Equal(-1, result.Item2);
    }

    private static AuthenticationInteractor CreateInteractor(string? authServiceKey, Mock<IAuthenticationDataAccess>? dataAccess = null) =>
        new(new AuthenticationInfo(OwnKey, "issuer", "audience", "salt", authServiceKey),
            (dataAccess ?? new Mock<IAuthenticationDataAccess>()).Object,
            new Mock<ILogger<AuthenticationInteractor>>().Object);

    private static string CreateToken(string key, string issuer = "issuer", string audience = "audience", DateTime? expires = null)
    {
        var credentials = new SigningCredentials(new SymmetricSecurityKey(Encoding.UTF8.GetBytes(key)), SecurityAlgorithms.HmacSha256);
        var token = new JwtSecurityToken(issuer, audience, new[] { new Claim("sub", "220") }, expires: expires ?? DateTime.UtcNow.AddDays(7), signingCredentials: credentials);
        return new JwtSecurityTokenHandler().WriteToken(token);
    }
}
