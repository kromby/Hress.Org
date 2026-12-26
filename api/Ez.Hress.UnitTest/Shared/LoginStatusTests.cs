using Ez.Hress.FunctionsApi;
using Ez.Hress.Shared.DataAccess;
using Ez.Hress.Shared.Entities;
using Ez.Hress.Shared.UseCases;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Internal;
using Microsoft.Extensions.Logging;
using Microsoft.IdentityModel.Tokens;
using Moq;
using System.IdentityModel.Tokens.Jwt;
using System.Net;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;

namespace Ez.Hress.UnitTest.Shared;

public class LoginStatusTests
{
    private static readonly string OwnKey = RandomNumberGenerator.GetHexString(64);
    private static readonly string AuthServiceKey = RandomNumberGenerator.GetHexString(64);

    private readonly Mock<ILoginStatusDataAccess> _dataAccess = new();
    private readonly Clock _clock = new();
    private readonly LoginStatusInteractor _interactor;

    public LoginStatusTests() => _interactor = Create(_dataAccess.Object);

    [Theory]
    [InlineData(true, false)]
    [InlineData(false, true)]
    public async Task HasEnded_FollowsTheAuthService(bool active, bool expected)
    {
        _dataAccess.Setup(x => x.IsActive(It.IsAny<string>())).ReturnsAsync(active);
        Assert.Equal(expected, await _interactor.HasEndedAsync(Token(AuthServiceKey)));
    }

    [Fact]
    public async Task HasEnded_AsksOncePerMinuteAndNoticesTheChange()
    {
        var token = Token(AuthServiceKey);
        _dataAccess.Setup(x => x.IsActive(token)).ReturnsAsync(true);
        Assert.False(await _interactor.HasEndedAsync(token));

        _dataAccess.Setup(x => x.IsActive(token)).ReturnsAsync(false);
        _clock.UtcNow += TimeSpan.FromSeconds(59);
        Assert.False(await _interactor.HasEndedAsync(token));
        _clock.UtcNow += TimeSpan.FromSeconds(1);
        Assert.True(await _interactor.HasEndedAsync(token));
        _dataAccess.Verify(x => x.IsActive(token), Times.Exactly(2));
    }

    [Fact]
    public async Task HasEnded_StaysEnded_WhenTheAuthServiceIsDownLater()
    {
        var token = Token(AuthServiceKey);
        _dataAccess.Setup(x => x.IsActive(token)).ReturnsAsync(false);
        Assert.True(await _interactor.HasEndedAsync(token));

        _dataAccess.Setup(x => x.IsActive(token)).ThrowsAsync(new HttpRequestException());
        _clock.UtcNow += TimeSpan.FromDays(6);
        Assert.True(await _interactor.HasEndedAsync(token));
    }

    [Fact]
    public async Task HasEnded_NoAnswer_AcceptsTheLoginAndTriesAgainLater()
    {
        // Deliberate: otherwise nobody could use the site while the auth service is down.
        var token = Token(AuthServiceKey);
        _dataAccess.Setup(x => x.IsActive(token)).ThrowsAsync(new HttpRequestException());
        Assert.False(await _interactor.HasEndedAsync(token));

        _dataAccess.Setup(x => x.IsActive(token)).ReturnsAsync(false);
        _clock.UtcNow += LoginStatusInteractor.CacheTime;
        Assert.True(await _interactor.HasEndedAsync(token));
    }

    [Fact]
    public async Task HasEnded_SlowAnswer_IsWaitedForOnceAndUsedWhenItArrives()
    {
        var token = Token(AuthServiceKey);
        var answer = new TaskCompletionSource<bool>();
        _dataAccess.Setup(x => x.IsActive(token)).Returns(answer.Task);

        Assert.False(await _interactor.HasEndedAsync(token));
        // The wait is over, so this one must be answered right away.
        Assert.True(_interactor.HasEndedAsync(token).IsCompleted);

        answer.SetResult(false);
        await Task.Yield();
        Assert.True(await _interactor.HasEndedAsync(token));
        _dataAccess.Verify(x => x.IsActive(token), Times.Once);
    }

    [Fact]
    public async Task HasEnded_OtherTokens_AreNotSentToTheAuthService()
    {
        // The auth service would call tokens from our own old login "not active", and log those users out.
        foreach (var token in new[] { Token(OwnKey), Token(RandomNumberGenerator.GetHexString(64)), Token(AuthServiceKey, DateTime.UtcNow.AddHours(-1)), "garbage", "a.b.c" })
            Assert.False(await _interactor.HasEndedAsync(token));
        _dataAccess.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task HasEnded_AddressNotSet_AcceptsTheLogin() => Assert.False(await Create(null).HasEndedAsync(Token(AuthServiceKey)));

    [Fact]
    public async Task Middleware_EndedLogin_Returns401WithReasonAndDoesNotRunTheFunction()
    {
        _dataAccess.Setup(x => x.IsActive(It.IsAny<string>())).ReturnsAsync(false);
        var (context, ran) = await RunMiddlewareAsync("token " + Token(AuthServiceKey));

        Assert.False(ran);
        Assert.Equal(401, context.Response.StatusCode);
        context.Response.Body.Position = 0;
        Assert.Equal("""{"error":"login_ended"}""", await new StreamReader(context.Response.Body).ReadToEndAsync());
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("token")]
    [InlineData("token ")]
    [InlineData("token garbage")]
    public async Task Middleware_NoOrInvalidToken_IsLeftToTheFunction(string? header)
    {
        Assert.True((await RunMiddlewareAsync(header)).Ran);
        _dataAccess.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task Middleware_SeesEveryTokenTheFunctionsAccept()
    {
        // If the functions read a header the middleware doesn't, a login that has been ended would still work with it.
        _dataAccess.Setup(x => x.IsActive(It.IsAny<string>())).ReturnsAsync(false);
        var token = Token(AuthServiceKey);
        foreach (var header in new[] { $"token {token}", $"TOKEN {token}", $"token {token} more", $"\ttoken {token}" })
        {
            var headers = new HeaderDictionary { ["X-Custom-Authorization"] = header };
            Assert.True(AuthenticationUtil.GetAuthenticatedUserID(Authentication(), headers, Mock.Of<ILogger>(), out _));
            Assert.False((await RunMiddlewareAsync(header)).Ran);
        }
    }

    [Theory]
    [InlineData(HttpStatusCode.OK, """{"active":true}""", true)]
    [InlineData(HttpStatusCode.OK, """{"active":false}""", false)]
    [InlineData(HttpStatusCode.OK, "{}", null)]
    [InlineData(HttpStatusCode.OK, "<html></html>", null)]
    [InlineData(HttpStatusCode.NotFound, """{"active":false}""", null)]
    [InlineData(HttpStatusCode.InternalServerError, "", null)]
    public async Task HttpAccess_OnlyTrustsAProperAnswer(HttpStatusCode status, string body, bool? expected)
    {
        var handler = new Handler(status, body);
        var access = new LoginStatusHttpAccess(new HttpClient(handler), new Uri("https://auth.example/"));

        if (expected == null)
            await Assert.ThrowsAnyAsync<Exception>(() => access.IsActive("a.b+c"));
        else
            Assert.Equal(expected, await access.IsActive("a.b+c"));

        Assert.Equal("POST https://auth.example/api/introspect token=a.b%2Bc", handler.Sent);
    }

    private async Task<(HttpContext Context, bool Ran)> RunMiddlewareAsync(string? header)
    {
        var context = new DefaultHttpContext();
        context.Response.Body = new MemoryStream();
        if (header != null)
            context.Request.Headers["X-Custom-Authorization"] = header;
        var ran = false;
        await new LoginEndedMiddleware(_interactor, Mock.Of<ILogger<LoginEndedMiddleware>>()).InvokeAsync(context, () => { ran = true; return Task.CompletedTask; });
        return (context, ran);
    }

    private static AuthenticationInteractor Authentication() =>
        new(new AuthenticationInfo(OwnKey, "issuer", "audience", "salt", AuthServiceKey), Mock.Of<IAuthenticationDataAccess>(), Mock.Of<ILogger<AuthenticationInteractor>>());

    private LoginStatusInteractor Create(ILoginStatusDataAccess? dataAccess) =>
        new(Authentication(), new MemoryCache(new MemoryCacheOptions { Clock = _clock }), Mock.Of<ILogger<LoginStatusInteractor>>(), dataAccess);

    private static string Token(string key, DateTime? expires = null)
    {
        var credentials = new SigningCredentials(new SymmetricSecurityKey(Encoding.UTF8.GetBytes(key)), SecurityAlgorithms.HmacSha256);
        return new JwtSecurityTokenHandler().WriteToken(new JwtSecurityToken("issuer", "audience", [new Claim("sub", "220")], expires: expires ?? DateTime.UtcNow.AddDays(7), signingCredentials: credentials));
    }

    private sealed class Clock : ISystemClock
    {
        public DateTimeOffset UtcNow { get; set; } = DateTimeOffset.UnixEpoch;
    }

    private sealed class Handler(HttpStatusCode status, string body) : HttpMessageHandler
    {
        public string? Sent { get; private set; }

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Sent = $"{request.Method} {request.RequestUri} {await request.Content!.ReadAsStringAsync(cancellationToken)}";
            return new HttpResponseMessage(status) { Content = new StringContent(body, Encoding.UTF8, "application/json") };
        }
    }
}
