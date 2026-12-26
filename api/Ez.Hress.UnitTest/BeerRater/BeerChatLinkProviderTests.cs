using Ez.Hress.BeerRater.Entities;
using Ez.Hress.BeerRater.UseCases;
using Microsoft.Extensions.Logging;
using Moq;

namespace Ez.Hress.UnitTest.BeerRater;

public class BeerChatLinkProviderTests
{
    private const string SeasonID = "jolabjor-2026";

    private readonly Mock<IBeerDataAccess> _beerMock = new();
    private readonly Mock<IBeerSeasonDataAccess> _seasonMock = new();
    private readonly Mock<IBeerChatThreadDataAccess> _threadMock = new();

    private BeerChatLinkProvider Arrange(DateTime? endDate = null, params string[] beerIDs)
    {
        _seasonMock.Setup(d => d.GetSeasonsAsync()).ReturnsAsync(new List<Season>
        {
            new() { ID = SeasonID, Name = "Jólabjór 2026", StartDate = new DateTime(2026, 11, 1, 0, 0, 0, DateTimeKind.Utc), EndDate = endDate },
        });
        _seasonMock.Setup(d => d.GetSeasonBeerIDsAsync(SeasonID)).ReturnsAsync(beerIDs.ToList());
        _beerMock.Setup(d => d.GetBeersAsync()).ReturnsAsync(beerIDs.Select(id => new Beer { ID = id, Name = id }).ToList());
        _threadMock.Setup(d => d.GetThreadIDsAsync(SeasonID)).ReturnsAsync(new Dictionary<string, int> { ["b1"] = 200, ["á/b"] = 201 });

        var seasonInteractor = new SeasonInteractor(_seasonMock.Object, Mock.Of<IBeerSeasonTypeDataAccess>(), Mock.Of<ILogger<SeasonInteractor>>());
        var beerInteractor = new BeerInteractor(_beerMock.Object, _seasonMock.Object, seasonInteractor, Mock.Of<ILogger<BeerInteractor>>());
        return new BeerChatLinkProvider(77, seasonInteractor, beerInteractor, _threadMock.Object, Mock.Of<ILogger<BeerChatLinkProvider>>());
    }

    [Fact]
    public async Task GetLinks_CurrentSeason_LinksToTheBeers()
    {
        var provider = Arrange(null, "b1", "á/b");

        var links = await provider.GetLinksAsync();

        Assert.Equal(77, provider.CategoryID);
        Assert.Equal(new Dictionary<int, string> { [200] = "/beer/b1", [201] = "/beer/%C3%A1%2Fb" }, links);
    }

    [Fact]
    public async Task GetLinks_BeerNoLongerInTheSeason_LeftOut()
    {
        var links = await Arrange(null, "b1").GetLinksAsync();

        Assert.Equal(new[] { 200 }, links.Keys);
    }

    [Fact]
    public async Task GetLinks_NoSeason_Empty()
    {
        var provider = Arrange();
        _seasonMock.Setup(d => d.GetSeasonsAsync()).ReturnsAsync(new List<Season>());

        Assert.Empty(await provider.GetLinksAsync());
    }

    [Fact]
    public async Task GetLinks_StorageFails_ReturnsEmpty()
    {
        var provider = Arrange(null, "b1");
        _threadMock.Setup(d => d.GetThreadIDsAsync(SeasonID)).ThrowsAsync(new InvalidOperationException("storage"));

        Assert.Empty(await provider.GetLinksAsync());
    }
}
