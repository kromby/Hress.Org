using Ez.Hress.FunctionsApi.Users;
using Ez.Hress.Shared.Entities;
using Ez.Hress.Shared.UseCases;
using Ez.Hress.UserProfile.Entities;
using Ez.Hress.UserProfile.UseCases;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;
using Microsoft.IdentityModel.Tokens;
using Moq;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;

namespace Ez.Hress.UnitTest.UserProfile;

public class UsersFunctionTests
{
    private static readonly string Key = RandomNumberGenerator.GetHexString(64);

    private readonly Mock<IUserProfileDataAccess> _dataAccess = new();
    private readonly Mock<IUserInteractor> _users = new();
    private readonly UsersFunction _function;

    public UsersFunctionTests()
    {
        var authentication = new AuthenticationInteractor(new AuthenticationInfo(Key, "issuer", "audience", "salt", Key), Mock.Of<ILogger<AuthenticationInteractor>>());
        var profiles = new UserProfileInteractor(_dataAccess.Object, _users.Object, Mock.Of<ILogger<UserProfileInteractor>>());
        _function = new UsersFunction(authentication, profiles, _users.Object, Mock.Of<ILogger<UsersFunction>>());

        var ids = Enumerable.Range(1, 8).ToList();
        _users.Setup(x => x.GetUsers("US_L_HRESS")).ReturnsAsync([.. ids.Select(id => new UserBasicEntity { ID = id, Username = $"user{id}" })]);
        _dataAccess.Setup(x => x.GetBirthdays()).ReturnsAsync(ids.ToDictionary(id => id, id => new DateOnly(1980, 1, id)));
    }

    [Fact]
    public async Task Birthdays_NoToken_Returns401()
    {
        Assert.IsType<UnauthorizedResult>(await _function.RunBirthdaysAsync(Request("?role=US_L_HRESS&count=6", loggedIn: false)));
        _dataAccess.VerifyNoOtherCalls();
        _users.VerifyNoOtherCalls();
    }

    [Theory]
    [InlineData("")]
    [InlineData("?role=&count=6")]
    [InlineData("?role=US_L_HRESS&count=0")]
    [InlineData("?role=US_L_HRESS&count=21")]
    [InlineData("?role=US_L_HRESS&count=x")]
    public async Task Birthdays_InvalidInput_Returns400(string query) =>
        Assert.IsType<BadRequestObjectResult>(await _function.RunBirthdaysAsync(Request(query)));

    [Fact]
    public async Task Birthdays_UnknownRole_Returns400()
    {
        _users.Setup(x => x.GetUsers("NOPE")).ThrowsAsync(new ArgumentException("Unrecognized role code"));
        Assert.IsType<BadRequestObjectResult>(await _function.RunBirthdaysAsync(Request("?role=NOPE")));
    }

    [Fact]
    public async Task Birthdays_CountLeftOut_ReturnsSix()
    {
        var result = Assert.IsType<OkObjectResult>(await _function.RunBirthdaysAsync(Request("?role=US_L_HRESS")));
        Assert.Equal(6, Assert.IsAssignableFrom<IList<Birthday>>(result.Value).Count);
    }

    [Fact]
    public async Task Profile_NoToken_Returns401()
    {
        Assert.IsType<UnauthorizedResult>(await _function.RunProfileAsync(Request(loggedIn: false), 1));
        _dataAccess.VerifyNoOtherCalls();
        _users.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task Profile_UnknownUser_Returns404() =>
        Assert.IsType<NotFoundResult>(await _function.RunProfileAsync(Request(), 99));

    [Fact]
    public async Task Profile_ReturnsTheMember()
    {
        _dataAccess.Setup(x => x.GetUser(1)).ReturnsAsync(new UserBasicEntity { ID = 1, Username = "user1" });
        _dataAccess.Setup(x => x.GetTexts(1)).ReturnsAsync(new Dictionary<string, string>());
        _dataAccess.Setup(x => x.GetContacts(1)).ReturnsAsync([]);
        _dataAccess.Setup(x => x.GetPhotoIds(1)).ReturnsAsync([]);
        _users.Setup(x => x.GetUsers("US_L_HEAD")).ReturnsAsync([]);

        var result = Assert.IsType<OkObjectResult>(await _function.RunProfileAsync(Request(), 1));
        Assert.Equal("user1", Assert.IsType<MemberProfile>(result.Value).User.Username);
    }

    private static HttpRequest Request(string query = "", bool loggedIn = true)
    {
        var request = new DefaultHttpContext().Request;
        request.Method = "GET";
        request.QueryString = new QueryString(query);
        if (loggedIn)
            request.Headers["X-Custom-Authorization"] = "token " + Token();
        return request;
    }

    private static string Token()
    {
        var credentials = new SigningCredentials(new SymmetricSecurityKey(Encoding.UTF8.GetBytes(Key)), SecurityAlgorithms.HmacSha256);
        return new JwtSecurityTokenHandler().WriteToken(new JwtSecurityToken("issuer", "audience", [new Claim("sub", "220")], expires: DateTime.UtcNow.AddDays(7), signingCredentials: credentials));
    }
}
