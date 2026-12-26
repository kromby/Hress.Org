using Ez.Hress.Shared.Entities;
using Ez.Hress.Shared.UseCases;
using Ez.Hress.UserProfile.Entities;
using Ez.Hress.UserProfile.UseCases;
using Microsoft.Extensions.Logging;
using Moq;

namespace Ez.Hress.UnitTest.UserProfile;

public class BirthdayTests
{
    private static readonly DateOnly Today = new(2026, 12, 26);

    private readonly Mock<IUserProfileDataAccess> _dataAccess = new();
    private readonly Mock<IUserInteractor> _users = new();
    private readonly UserProfileInteractor _interactor;

    public BirthdayTests()
    {
        _interactor = new UserProfileInteractor(_dataAccess.Object, _users.Object, Mock.Of<ILogger<UserProfileInteractor>>());
        Group("US_L_HRESS", 1, 2, 3);
        Group("US_L_FRND", 3, 4);
    }

    [Theory]
    [InlineData("1978-12-28", "2026-12-26", "2026-12-28")]
    [InlineData("1978-12-26", "2026-12-26", "2026-12-26")] // today
    [InlineData("1980-01-03", "2026-12-26", "2027-01-03")] // next year
    [InlineData("1980-02-29", "2027-01-01", "2027-02-28")]
    [InlineData("1980-02-29", "2027-03-01", "2028-02-29")]
    public void Next(string born, string today, string expected) =>
        Assert.Equal(DateOnly.Parse(expected), Birthday.Next(DateOnly.Parse(born), DateOnly.Parse(today)));

    [Fact]
    public async Task GetNextBirthdays_SoonestFirst_AcrossNewYear()
    {
        Birthdays((1, new(1980, 1, 3)), (2, new(1978, 12, 28)), (3, new(1979, 12, 25)));
        Assert.Equal(new[] { 2, 1, 3 }, await NextIds(["US_L_HRESS"], 6));
    }

    [Fact]
    public async Task GetNextBirthdays_ReturnsCount()
    {
        Birthdays((1, new(1980, 1, 3)), (2, new(1978, 12, 28)), (3, new(1979, 12, 25)));
        Assert.Equal(new[] { 2, 1 }, await NextIds(["US_L_HRESS"], 2));
    }

    [Fact]
    public async Task GetNextBirthdays_UserInTwoGroups_AppearsOnce()
    {
        Birthdays((3, new(1979, 12, 25)), (4, new(1979, 5, 1)));
        Assert.Equal(new[] { 4, 3 }, await NextIds(["US_L_HRESS", "US_L_FRND"], 6));
    }

    [Fact]
    public async Task GetNextBirthdays_OnlyUsersInTheGroups()
    {
        Birthdays((1, new(1980, 1, 3)), (99, new(1978, 12, 28)));
        Assert.Equal(new[] { 1 }, await NextIds(["US_L_HRESS"], 6));
    }

    [Fact]
    public async Task GetNextBirthdays_YearOne_IsNoBirthday()
    {
        Birthdays((1, new(1, 1, 1)), (2, new(1978, 12, 28)));
        Assert.Equal(new[] { 2 }, await NextIds(["US_L_HRESS"], 6));
    }

    [Theory]
    [InlineData(new string[0], 6)]
    [InlineData(new[] { "" }, 6)]
    [InlineData(new[] { "US_L_HRESS", "" }, 6)]
    [InlineData(new[] { "US_L_HRESS" }, 0)]
    [InlineData(new[] { "US_L_HRESS" }, 21)]
    public async Task GetNextBirthdays_InvalidInput_Throws(string[] roles, int count)
    {
        await Assert.ThrowsAsync<ArgumentException>(() => _interactor.GetNextBirthdaysAsync(roles, count, Today));
        _users.Verify(x => x.GetUsers(It.IsAny<string?>()), Times.Never);
    }

    private async Task<int[]> NextIds(string[] roles, int count) =>
        [.. (await _interactor.GetNextBirthdaysAsync(roles, count, Today)).Select(b => b.User.ID)];

    private void Group(string role, params int[] ids) =>
        _users.Setup(x => x.GetUsers(role)).ReturnsAsync([.. ids.Select(id => new UserBasicEntity { ID = id, Username = $"user{id}" })]);

    private void Birthdays(params (int UserId, DateOnly Date)[] birthdays) =>
        _dataAccess.Setup(x => x.GetBirthdays()).ReturnsAsync(birthdays.ToDictionary(b => b.UserId, b => b.Date));
}
