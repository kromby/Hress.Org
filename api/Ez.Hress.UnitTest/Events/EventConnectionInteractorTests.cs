using Ez.Hress.Events.Entities;
using Ez.Hress.Events.UseCases;
using Microsoft.Extensions.Logging;
using Moq;

namespace Ez.Hress.UnitTest.Events;

public class EventConnectionInteractorTests
{
    private readonly Mock<IEventConnectionDataAccess> _connections = new();
    private readonly EventConnectionInteractor _interactor;

    public EventConnectionInteractorTests()
    {
        var timeProvider = new Mock<TimeProvider>();
        timeProvider.Setup(t => t.GetUtcNow()).Returns(new DateTimeOffset(2026, 12, 26, 21, 30, 0, TimeSpan.Zero));
        _interactor = new EventConnectionInteractor(_connections.Object, Mock.Of<IEventDataAccess>(), Mock.Of<ILogger<EventConnectionInteractor>>(), timeProvider.Object);
    }

    private async Task<IList<ConnectionOption>> GetOptions(params ConnectableNight[] nights)
    {
        _connections.Setup(c => c.GetConnectableNights(7, new DateTime(2025, 12, 26))).ReturnsAsync(nights);
        return await _interactor.GetOptionsAsync(7);
    }

    private static ConnectableNight Night(int id, DateTime date) => new(ConnectionTypes.Hardhead, id, id, date, null);

    [Fact]
    public async Task Options_ComingOnesFirst_ThenTheLatest()
    {
        var options = await GetOptions(
            Night(1, new DateTime(2026, 6, 1)), Night(2, new DateTime(2027, 2, 28)), Night(3, new DateTime(2026, 12, 26, 20, 0, 0)),
            Night(4, new DateTime(2026, 12, 25, 20, 0, 0)), Night(5, new DateTime(2027, 1, 15, 20, 0, 0)));

        Assert.Equal(new[] { 3, 5, 2, 4, 1 }, options.Select(o => o.ID));
    }

    [Fact]
    public async Task Options_HaveTheNameAndAddressOfTheirPages()
    {
        var options = await GetOptions(
            new ConnectableNight(ConnectionTypes.Hardhead, 123, 250, new DateTime(2027, 1, 15, 20, 0, 0), "Bláskógar 3"),
            new ConnectableNight(ConnectionTypes.DinnerParty, 456, 1, new DateTime(2019, 11, 2), "Heima hjá Jónsa"));

        Assert.Equal(("hardhead", "Harðhaus #250", "/hardhead/123", "Bláskógar 3"), (options[0].Type, options[0].Name, options[0].Href, options[0].Location));
        Assert.Equal(("dinnerparty", "Matar- og Rauðvínskvöld 2019", "/dinnerparties/456", "Heima hjá Jónsa"), (options[1].Type, options[1].Name, options[1].Href, options[1].Location));
    }

    [Theory]
    [InlineData("2027-01-31T00:00:00", "janúar 2027", false)] // Can be a placeholder
    [InlineData("2027-01-15T20:00:00", "15. janúar 2027", true)]
    [InlineData("2026-12-26T00:00:00", "26. desember 2026", true)] // Today
    [InlineData("2026-11-20T00:00:00", "20. nóvember 2026", true)]
    public async Task Options_ShowTheDayWhenItIsKnown(string date, string expected, bool isDayKnown)
    {
        var night = Night(1, DateTime.Parse(date, System.Globalization.CultureInfo.InvariantCulture));

        var option = Assert.Single(await GetOptions(night));

        Assert.Equal(expected, option.DateString);
        Assert.Equal(isDayKnown ? night.Date : null, option.Date);
    }
}
