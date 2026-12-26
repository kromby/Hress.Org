using Ez.Hress.Shared.Entities;
using Ez.Hress.Shared.UseCases;
using Ez.Hress.UserProfile.Entities;
using Ez.Hress.UserProfile.UseCases;
using Microsoft.Extensions.Logging;
using Moq;
using Newtonsoft.Json;

namespace Ez.Hress.UnitTest.UserProfile;

public class MemberProfileTests
{
    private const int UserId = 2630;

    private readonly Mock<IUserProfileDataAccess> _dataAccess = new();
    private readonly Mock<IUserInteractor> _users = new();
    private readonly UserProfileInteractor _interactor;

    public MemberProfileTests()
    {
        _interactor = new UserProfileInteractor(_dataAccess.Object, _users.Object, Mock.Of<ILogger<UserProfileInteractor>>());
        _dataAccess.Setup(x => x.GetUser(UserId)).ReturnsAsync(new UserBasicEntity { ID = UserId, Username = "Kromby", ProfilePhotoId = 5 });
        _dataAccess.Setup(x => x.GetBirthdays()).ReturnsAsync(new Dictionary<int, DateOnly>());
        _dataAccess.Setup(x => x.GetContacts(UserId)).ReturnsAsync([]);
        _dataAccess.Setup(x => x.GetPhotoIds(UserId)).ReturnsAsync([]);
        _users.Setup(x => x.GetUsers("US_L_HEAD")).ReturnsAsync([]);
        Texts();
    }

    [Fact]
    public async Task AllFields()
    {
        Texts(("TXT_FNAME", "Jón"), ("TXT_SNAME", "Jónsson"), ("TXT_CITY", "Reykjavík"), ("TXT_MOTTO", "Áfram"), ("TXT_DSCPRT", "Um mig"), ("TXT_INTRST", "Bjór"));
        _dataAccess.Setup(x => x.GetBirthdays()).ReturnsAsync(new Dictionary<int, DateOnly> { [UserId] = new(1978, 12, 28), [1] = new(1980, 1, 1) });
        _dataAccess.Setup(x => x.GetContacts(UserId)).ReturnsAsync([new Contact("Netfang", "a@b.is")]);

        var profile = await GetProfile();

        Assert.Equal("Kromby", profile.User.Username);
        Assert.Equal("Jón Jónsson", profile.FullName);
        Assert.Equal(new DateOnly(1978, 12, 28), profile.Birthday);
        Assert.Equal("Reykjavík", profile.Town);
        Assert.Equal("Áfram", profile.Motto);
        Assert.Equal("Um mig", profile.AboutMe);
        Assert.Equal("Bjór", profile.Interests);
        Assert.Equal(new Contact("Netfang", "a@b.is"), Assert.Single(profile.Contacts));
    }

    [Fact]
    public async Task NoRows()
    {
        var profile = await GetProfile();

        Assert.Equal("Kromby", profile.FullName);
        Assert.Null(profile.Birthday);
        Assert.Null(profile.Town);
        Assert.Null(profile.Motto);
        Assert.Null(profile.AboutMe);
        Assert.Null(profile.Interests);
        Assert.Empty(profile.Contacts);
        Assert.Empty(profile.Photos);
    }

    [Fact]
    public async Task YearOne_IsNoBirthday()
    {
        _dataAccess.Setup(x => x.GetBirthdays()).ReturnsAsync(new Dictionary<int, DateOnly> { [UserId] = new(1, 1, 1) });
        Assert.Null((await GetProfile()).Birthday);
    }

    [Fact]
    public async Task BlankText_IsNull()
    {
        Texts(("TXT_MOTTO", "  "));
        Assert.Null((await GetProfile()).Motto);
    }

    [Fact]
    public async Task StreetIsNotReturned()
    {
        Texts(("TXT_STREET", "Gata 1"));
        Assert.DoesNotContain("Gata 1", JsonConvert.SerializeObject(await GetProfile()));
    }

    [Fact]
    public async Task MainPhotoAndDuplicatesAreLeftOut()
    {
        _dataAccess.Setup(x => x.GetPhotoIds(UserId)).ReturnsAsync([5, 6, 6, 7]);
        var photos = (await GetProfile()).Photos;
        Assert.Equal(new int?[] { 6, 7 }, photos.Select(p => p.ID));
        Assert.Equal("/api/images/6/content", photos[0].Href);
    }

    [Theory]
    [InlineData(UserId, true)]
    [InlineData(1, false)]
    public async Task IsHardhead_WhenInTheGroup(int hardheadId, bool expected)
    {
        _users.Setup(x => x.GetUsers("US_L_HEAD")).ReturnsAsync([new UserBasicEntity { ID = hardheadId }]);
        Assert.Equal(expected, (await GetProfile()).IsHardhead);
    }

    [Fact]
    public async Task UnknownUser_ReturnsNull() => Assert.Null(await _interactor.GetProfileAsync(1));

    private async Task<MemberProfile> GetProfile()
    {
        var profile = await _interactor.GetProfileAsync(UserId);
        Assert.NotNull(profile);
        return profile;
    }

    private void Texts(params (string Code, string Value)[] texts) =>
        _dataAccess.Setup(x => x.GetTexts(UserId)).ReturnsAsync(texts.ToDictionary(t => t.Code, t => t.Value));
}
