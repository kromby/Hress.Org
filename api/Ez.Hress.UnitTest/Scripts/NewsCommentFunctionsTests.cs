using Ez.Hress.FunctionsApi.News;
using Ez.Hress.Notifications.UseCases;
using Ez.Hress.Scripts.Entities;
using Ez.Hress.Scripts.UseCases;
using Ez.Hress.Shared.Entities;
using Ez.Hress.Shared.UseCases;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;
using Microsoft.IdentityModel.Tokens;
using Moq;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;

namespace Ez.Hress.UnitTest.Scripts;

public class NewsCommentFunctionsTests
{
    private static readonly string Key = RandomNumberGenerator.GetHexString(64);

    private readonly Mock<INewsDataAccess> _newsDataAccess = new();
    private readonly Mock<INewsCommentDataAccess> _commentDataAccess = new();
    private readonly NewsCommentFunctions _functions;

    public NewsCommentFunctionsTests()
    {
        var tokenValidator = new TokenValidator(new AuthenticationInfo(Key, "issuer", "audience"), Mock.Of<ILogger<TokenValidator>>());
        var notificationInteractor = new NotificationInteractor(
            Mock.Of<INotificationDataAccess>(),
            Mock.Of<INotificationSeenDataAccess>(),
            Mock.Of<IPushSubscriptionDataAccess>(),
            Mock.Of<IPushQueue>(),
            Mock.Of<ILogger<NotificationInteractor>>());
        var interactor = new NewsCommentInteractor(
            _newsDataAccess.Object,
            _commentDataAccess.Object,
            notificationInteractor,
            Mock.Of<ILogger<NewsCommentInteractor>>());
        _functions = new NewsCommentFunctions(tokenValidator, interactor, Mock.Of<ILogger<NewsCommentFunctions>>());

        _newsDataAccess.Setup(n => n.GetNews(42)).ReturnsAsync(new News { ID = 42, Name = "Frétt", InsertedBy = 10 });
        _commentDataAccess.Setup(c => c.GetCommenterIdsAsync(42)).ReturnsAsync([]);
    }

    [Fact]
    public async Task AllEndpoints_NoToken_Return401()
    {
        Assert.IsType<UnauthorizedResult>(await _functions.RunCommentsAsync(Request("GET", loggedIn: false), 42));
        Assert.IsType<UnauthorizedResult>(await _functions.RunCommentsAsync(Request("POST", "{\"content\":\"hi\"}", loggedIn: false), 42));
        Assert.IsType<UnauthorizedResult>(await _functions.RunCommentAsync(Request("PUT", "{\"content\":\"hi\"}", loggedIn: false), 42, 1));
        Assert.IsType<UnauthorizedResult>(await _functions.RunCommentAsync(Request("DELETE", loggedIn: false), 42, 1));
    }

    [Fact]
    public async Task GetComments_ExistingNews_Returns200()
    {
        var list = new List<NewsComment> { new() { ID = 1, NewsId = 42, Content = "Halló" } };
        _commentDataAccess.Setup(c => c.GetCommentsAsync(42)).ReturnsAsync(list);

        var result = Assert.IsType<OkObjectResult>(await _functions.RunCommentsAsync(Request("GET"), 42));
        Assert.Same(list, result.Value);
    }

    [Fact]
    public async Task GetComments_UnknownNews_Returns404()
    {
        _newsDataAccess.Setup(n => n.GetNews(99)).ReturnsAsync(new News());

        Assert.IsType<NotFoundResult>(await _functions.RunCommentsAsync(Request("GET"), 99));
    }

    [Fact]
    public async Task PostComment_Valid_Returns201()
    {
        _commentDataAccess.Setup(c => c.AddCommentAsync(42, 220, "Góð frétt", It.IsAny<DateTime>())).ReturnsAsync(5);
        _commentDataAccess.Setup(c => c.GetCommentAsync(42, 5)).ReturnsAsync(new NewsComment { ID = 5, NewsId = 42, Content = "Góð frétt", InsertedBy = 220 });

        var result = Assert.IsType<CreatedResult>(await _functions.RunCommentsAsync(Request("POST", "{\"content\":\"Góð frétt\"}"), 42));

        Assert.Equal("/api/news/42/comments/5", result.Location);
        Assert.Equal(5, Assert.IsType<NewsComment>(result.Value).ID);
    }

    [Theory]
    [InlineData("")]
    [InlineData("not-json")]
    [InlineData("{\"content\":\"   \"}")]
    public async Task PostComment_InvalidBody_Returns400(string body)
    {
        var result = await _functions.RunCommentsAsync(Request("POST", body), 42);
        Assert.True(result is BadRequestResult or BadRequestObjectResult);
    }

    [Fact]
    public async Task PutComment_Author_Returns200_NonAuthor_Returns403()
    {
        _commentDataAccess.Setup(c => c.GetCommentAsync(42, 5)).ReturnsAsync(new NewsComment { ID = 5, NewsId = 42, Content = "Gamalt", InsertedBy = 220 });
        _commentDataAccess.Setup(c => c.UpdateCommentAsync(42, 5, 220, "Nýtt", It.IsAny<DateTime>())).ReturnsAsync(true);

        var ok = Assert.IsType<OkObjectResult>(await _functions.RunCommentAsync(Request("PUT", "{\"content\":\"Nýtt\"}", userId: 220), 42, 5));
        Assert.Equal("Nýtt", Assert.IsType<NewsComment>(ok.Value).Content);

        var forbidden = Assert.IsType<StatusCodeResult>(await _functions.RunCommentAsync(Request("PUT", "{\"content\":\"Nýtt\"}", userId: 999), 42, 5));
        Assert.Equal(StatusCodes.Status403Forbidden, forbidden.StatusCode);
    }

    [Fact]
    public async Task DeleteComment_Author_Returns204_NonAuthor_Returns403_Missing_Returns404()
    {
        _commentDataAccess.Setup(c => c.GetCommentAsync(42, 5)).ReturnsAsync(new NewsComment { ID = 5, NewsId = 42, Content = "Eyða", InsertedBy = 220 });
        _commentDataAccess.Setup(c => c.DeleteCommentAsync(42, 5, 220, It.IsAny<DateTime>())).ReturnsAsync(true);

        Assert.IsType<NoContentResult>(await _functions.RunCommentAsync(Request("DELETE", userId: 220), 42, 5));

        var forbidden = Assert.IsType<StatusCodeResult>(await _functions.RunCommentAsync(Request("DELETE", userId: 999), 42, 5));
        Assert.Equal(StatusCodes.Status403Forbidden, forbidden.StatusCode);

        Assert.IsType<NotFoundResult>(await _functions.RunCommentAsync(Request("DELETE", userId: 220), 42, 999));
    }

    private static HttpRequest Request(string method, string? body = null, bool loggedIn = true, int userId = 220)
    {
        var context = new DefaultHttpContext();
        context.Request.Method = method;
        if (body != null)
        {
            context.Request.Body = new MemoryStream(Encoding.UTF8.GetBytes(body));
        }
        if (loggedIn)
        {
            context.Request.Headers["X-Custom-Authorization"] = "token " + Token(userId);
        }
        return context.Request;
    }

    private static string Token(int userId)
    {
        var credentials = new SigningCredentials(new SymmetricSecurityKey(Encoding.UTF8.GetBytes(Key)), SecurityAlgorithms.HmacSha256);
        return new JwtSecurityTokenHandler().WriteToken(new JwtSecurityToken("issuer", "audience", [new Claim("sub", userId.ToString())], expires: DateTime.UtcNow.AddDays(7), signingCredentials: credentials));
    }
}
