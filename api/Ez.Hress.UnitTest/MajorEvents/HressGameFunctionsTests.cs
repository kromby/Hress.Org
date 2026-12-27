using Ez.Hress.FunctionsApi.HressGames;
using Ez.Hress.MajorEvents.Entities;
using Ez.Hress.MajorEvents.UseCases;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;
using Moq;

namespace Ez.Hress.UnitTest.MajorEvents;

public class HressGameFunctionsTests
{
    private readonly HressGame _game = new() { ID = 5138, Number = 2010 };
    private readonly HressGameChallenge _challenge = new() { ID = 4798, Name = "Bjórþol" };
    private readonly HressGameFunctions _functions;

    public HressGameFunctionsTests()
    {
        var dataAccess = new Mock<IHressGameDataAccess>();
        dataAccess.Setup(d => d.GetGamesAsync()).ReturnsAsync([_game]);
        dataAccess.Setup(d => d.GetGameAsync(_game.ID)).ReturnsAsync(_game);
        dataAccess.Setup(d => d.GetAlbumsAsync(_game.ID)).ReturnsAsync([]);
        dataAccess.Setup(d => d.GetChallengesAsync()).ReturnsAsync([_challenge]);
        dataAccess.Setup(d => d.GetChallengeAsync(_challenge.ID)).ReturnsAsync(_challenge);
        dataAccess.Setup(d => d.GetWinnersAsync(_challenge.ID)).ReturnsAsync([]);

        var interactor = new HressGameInteractor(dataAccess.Object, Mock.Of<ILogger<HressGameInteractor>>());
        _functions = new HressGameFunctions(interactor, Mock.Of<ILogger<HressGameFunctions>>());
    }

    [Fact]
    public async Task Lists_ReturnAll()
    {
        var games = Assert.IsType<OkObjectResult>(await _functions.RunGamesAsync(Request()));
        var challenges = Assert.IsType<OkObjectResult>(await _functions.RunChallengesAsync(Request()));

        Assert.Equal([_game], Assert.IsAssignableFrom<IList<HressGame>>(games.Value));
        Assert.Equal([_challenge], Assert.IsAssignableFrom<IList<HressGameChallenge>>(challenges.Value));
    }

    [Fact]
    public async Task Single_ReturnsIt()
    {
        var game = Assert.IsType<OkObjectResult>(await _functions.RunGameAsync(Request(), _game.ID));
        var challenge = Assert.IsType<OkObjectResult>(await _functions.RunChallengeAsync(Request(), _challenge.ID));

        Assert.Same(_game, game.Value);
        Assert.Same(_challenge, challenge.Value);
    }

    [Fact]
    public async Task Unknown_Returns404()
    {
        Assert.IsType<NotFoundResult>(await _functions.RunGameAsync(Request(), 1));
        Assert.IsType<NotFoundResult>(await _functions.RunChallengeAsync(Request(), 1));
    }

    private static HttpRequest Request() => new DefaultHttpContext().Request;
}
