using Ez.Hress.Chat.UseCases;
using Microsoft.Extensions.Logging;

namespace Ez.Hress.BeerRater.UseCases;

// Links the chats about beers to the beers' pages, which only exist for the current season.
public class BeerChatLinkProvider : IChatLinkProvider
{
    private readonly SeasonInteractor _seasonInteractor;
    private readonly BeerInteractor _beerInteractor;
    private readonly IBeerChatThreadDataAccess _threadDataAccess;
    private readonly ILogger<BeerChatLinkProvider> _log;

    public BeerChatLinkProvider(int categoryID, SeasonInteractor seasonInteractor, BeerInteractor beerInteractor, IBeerChatThreadDataAccess threadDataAccess, ILogger<BeerChatLinkProvider> log)
    {
        CategoryID = categoryID;
        _seasonInteractor = seasonInteractor;
        _beerInteractor = beerInteractor;
        _threadDataAccess = threadDataAccess;
        _log = log;
    }

    public int CategoryID { get; }

    public async Task<IDictionary<int, string>> GetLinksAsync()
    {
        var links = new Dictionary<int, string>();
        try
        {
            var season = await _seasonInteractor.GetCurrentSeasonAsync();
            if (season == null)
                return links;

            var beerIDs = (await _beerInteractor.GetSeasonBeersAsync(season.ID)).Select(b => b.ID).ToHashSet(StringComparer.Ordinal);
            foreach (var (beerID, threadID) in await _threadDataAccess.GetThreadIDsAsync(season.ID))
            {
                if (beerIDs.Contains(beerID))
                    links[threadID] = $"/beer/{Uri.EscapeDataString(beerID)}";
            }

            return links;
        }
        catch (Exception ex)
        {
            // The beers are kept in another storage than the chats, which are still worth showing without it.
            _log.LogError(ex, "[{Class}.{Method}] Could not find the pages of the beers", nameof(BeerChatLinkProvider), nameof(GetLinksAsync));
            return new Dictionary<int, string>();
        }
    }
}
