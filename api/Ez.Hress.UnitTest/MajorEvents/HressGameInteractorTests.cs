using Ez.Hress.MajorEvents.Entities;
using Ez.Hress.MajorEvents.UseCases;
using Ez.Hress.Shared.Entities;
using Microsoft.Extensions.Logging;
using Moq;

namespace Ez.Hress.UnitTest.MajorEvents;

public class HressGameInteractorTests
{
    private readonly Mock<IHressGameDataAccess> _dataAccess = new(MockBehavior.Strict);
    private readonly HressGameInteractor _interactor;

    public HressGameInteractorTests()
    {
        _interactor = new HressGameInteractor(_dataAccess.Object, Mock.Of<ILogger<HressGameInteractor>>());
    }

    [Fact]
    public async Task GetGames_NewestFirst()
    {
        _dataAccess.Setup(d => d.GetGamesAsync())
            .ReturnsAsync([new HressGame { Number = 2002 }, new HressGame { Number = 2010 }, new HressGame { Number = 2006 }]);

        var games = await _interactor.GetGamesAsync();

        Assert.Equal([2010, 2006, 2002], games.Select(game => game.Number));
    }

    [Fact]
    public async Task GetGame_FillsInAlbums()
    {
        _dataAccess.Setup(d => d.GetGameAsync(5138)).ReturnsAsync(new HressGame { ID = 5138, Number = 2010 });
        _dataAccess.Setup(d => d.GetAlbumsAsync(5138)).ReturnsAsync([new HressGameAlbum { ID = 7, Name = "Hressleikinn 2010" }]);

        var game = await _interactor.GetGameAsync(5138);

        Assert.Equal(7, Assert.Single(game!.Albums).ID);
    }

    [Fact]
    public async Task Unknown_ReturnsNull()
    {
        // The mock is strict, so asking for albums or winners fails the test.
        _dataAccess.Setup(d => d.GetGameAsync(1)).ReturnsAsync((HressGame?)null);
        _dataAccess.Setup(d => d.GetChallengeAsync(1)).ReturnsAsync((HressGameChallenge?)null);

        Assert.Null(await _interactor.GetGameAsync(1));
        Assert.Null(await _interactor.GetChallengeAsync(1));
    }

    [Fact]
    public async Task GetChallenges_IcelandicOrder()
    {
        string[] expected = ["1 bjóra Öl Bong", "Baggahlaup", "Bjórþol", "Björflöskuopnun", "Reiptog", "Öl Bong hönnunarkeppni"];
        _dataAccess.Setup(d => d.GetChallengesAsync())
            .ReturnsAsync([.. expected.Reverse().Select(name => new HressGameChallenge { Name = name })]);

        var challenges = await _interactor.GetChallengesAsync();

        Assert.Equal(expected, challenges.Select(challenge => challenge.Name));
    }

    [Fact]
    public async Task GetChallenge_WinnersByNewestYearThenPosition()
    {
        _dataAccess.Setup(d => d.GetChallengeAsync(4798)).ReturnsAsync(new HressGameChallenge { ID = 4798 });
        _dataAccess.Setup(d => d.GetWinnersAsync(4798))
            .ReturnsAsync([Winner(2004, 1), Winner(2005, null), Winner(2005, 2), Winner(2005, 1)]);

        var challenge = await _interactor.GetChallengeAsync(4798);

        Assert.Equal([(2005, 1), (2005, 2), (2005, null), (2004, 1)], challenge!.Winners.Select(winner => (winner.Year, winner.Position)));
    }

    [Theory]
    [InlineData(null, "sek", null)]
    [InlineData(6.3, "mín.", "6,30 mín.")]
    [InlineData(3.0, "réttur/ir bjór(ar)", "3 réttur/ir bjór(ar)")]
    [InlineData(0.0, null, "0")]
    public void Result_ShowsValueAndUnit(double? value, string? unit, string? expected)
    {
        var winner = Winner(2005, 1);
        winner.Value = (decimal?)value;
        winner.Unit = unit;

        Assert.Equal(expected, winner.Result);
    }

    private static HressGameWinner Winner(int year, int? position) =>
        new() { Year = year, Position = position, User = new UserBasicEntity { ID = 2630 } };
}
