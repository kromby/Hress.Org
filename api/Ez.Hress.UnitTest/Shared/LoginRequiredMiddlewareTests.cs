using Ez.Hress.FunctionsApi;
using Ez.Hress.Shared.Entities;
using Ez.Hress.Shared.UseCases;
using Microsoft.AspNetCore.Http;
using Microsoft.Azure.Functions.Worker;
using Microsoft.Extensions.Logging;
using Microsoft.IdentityModel.Tokens;
using Moq;
using System.IdentityModel.Tokens.Jwt;
using System.Reflection;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;

namespace Ez.Hress.UnitTest.Shared;

public class LoginRequiredMiddlewareTests
{
    private static readonly string Key = RandomNumberGenerator.GetHexString(64);

    private static readonly string[] Functions = typeof(LoginRequiredMiddleware).Assembly.GetTypes()
        .SelectMany(type => type.GetMethods(BindingFlags.Instance | BindingFlags.Static | BindingFlags.Public | BindingFlags.NonPublic))
        .Select(method => method.GetCustomAttribute<FunctionAttribute>()?.Name)
        .OfType<string>()
        .ToArray();

    [Fact]
    public async Task OnlyImageAndVideoContentIsOpen()
    {
        var open = new List<string>();
        foreach (var function in Functions)
            if ((await RunAsync(function, null)).Ran)
                open.Add(function);

        Assert.Equal(["imagesContent", "videosContent"], open.Order());
        // Also names that match no function today.
        Assert.Equal(open.Order(), LoginRequiredMiddleware.OpenFunctions.Order());
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("token")]
    [InlineData("token ")]
    [InlineData("token garbage")]
    public async Task NoOrInvalidToken_Returns401WithReason(string? header) => await AssertRefusedAsync(header);

    [Fact]
    public async Task ExpiredTokenOrUnknownKey_Returns401WithReason()
    {
        await AssertRefusedAsync("token " + Token(Key, DateTime.UtcNow.AddHours(-1)));
        await AssertRefusedAsync("token " + Token(RandomNumberGenerator.GetHexString(64), DateTime.UtcNow.AddDays(1)));
    }

    [Fact]
    public async Task ValidToken_RunsTheFunction()
    {
        var (context, ran) = await RunAsync("news", "token " + Token(Key, DateTime.UtcNow.AddDays(1)));

        Assert.True(ran);
        Assert.Equal(200, context.Response.StatusCode);
    }

    private static async Task AssertRefusedAsync(string? header)
    {
        var (context, ran) = await RunAsync("news", header);

        Assert.False(ran);
        Assert.Equal(401, context.Response.StatusCode);
        context.Response.Body.Position = 0;
        Assert.Equal("""{"error":"login_required"}""", await new StreamReader(context.Response.Body).ReadToEndAsync());
    }

    private static async Task<(HttpContext Context, bool Ran)> RunAsync(string function, string? header)
    {
        var context = new DefaultHttpContext();
        context.Response.Body = new MemoryStream();
        if (header != null)
            context.Request.Headers["X-Custom-Authorization"] = header;
        var authentication = new AuthenticationInteractor(new AuthenticationInfo(Key, "issuer", "audience", "salt"), Mock.Of<ILogger<AuthenticationInteractor>>());
        var ran = false;
        await new LoginRequiredMiddleware(authentication, Mock.Of<ILogger<LoginRequiredMiddleware>>())
            .InvokeAsync(context, function, () => { ran = true; return Task.CompletedTask; });
        return (context, ran);
    }

    private static string Token(string key, DateTime expires)
    {
        var credentials = new SigningCredentials(new SymmetricSecurityKey(Encoding.UTF8.GetBytes(key)), SecurityAlgorithms.HmacSha256);
        return new JwtSecurityTokenHandler().WriteToken(new JwtSecurityToken("issuer", "audience", [new Claim("sub", "220")], expires: expires, signingCredentials: credentials));
    }
}
