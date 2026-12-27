using Ez.Hress.MajorEvents.Entities;
using Microsoft.Extensions.Logging;
using System.Globalization;

namespace Ez.Hress.MajorEvents.UseCases;

public class HressGameInteractor
{
    private const string _class = nameof(HressGameInteractor);
    private static readonly StringComparer _icelandicOrder = StringComparer.Create(CultureInfo.GetCultureInfo("is-IS"), ignoreCase: true);

    private readonly IHressGameDataAccess _hressGameDataAccess;
    private readonly ILogger<HressGameInteractor> _log;

    public HressGameInteractor(IHressGameDataAccess hressGameDataAccess, ILogger<HressGameInteractor> log)
    {
        _hressGameDataAccess = hressGameDataAccess;
        _log = log;
    }

    /// <summary>All years, newest first.</summary>
    public async Task<IList<HressGame>> GetGamesAsync()
    {
        _log.LogInformation("[{Class}.{Method}] Getting all games", _class, nameof(GetGamesAsync));

        var games = await _hressGameDataAccess.GetGamesAsync();
        return [.. games.OrderByDescending(game => game.Number)];
    }

    /// <summary>One year with its albums, or null when it doesn't exist.</summary>
    public async Task<HressGame?> GetGameAsync(int id)
    {
        _log.LogInformation("[{Class}.{Method}] ID: {ID}", _class, nameof(GetGameAsync), id);

        var game = await _hressGameDataAccess.GetGameAsync(id);
        if (game != null)
            game.Albums = await _hressGameDataAccess.GetAlbumsAsync(id);

        return game;
    }

    /// <summary>All challenges, by name.</summary>
    public async Task<IList<HressGameChallenge>> GetChallengesAsync()
    {
        _log.LogInformation("[{Class}.{Method}] Getting all challenges", _class, nameof(GetChallengesAsync));

        var challenges = await _hressGameDataAccess.GetChallengesAsync();
        return [.. challenges.OrderBy(challenge => challenge.Name, _icelandicOrder)];
    }

    /// <summary>One challenge with its winners, newest year first, or null when it doesn't exist.</summary>
    public async Task<HressGameChallenge?> GetChallengeAsync(int id)
    {
        _log.LogInformation("[{Class}.{Method}] ID: {ID}", _class, nameof(GetChallengeAsync), id);

        var challenge = await _hressGameDataAccess.GetChallengeAsync(id);
        if (challenge != null)
        {
            var winners = await _hressGameDataAccess.GetWinnersAsync(id);
            challenge.Winners = [.. winners.OrderByDescending(winner => winner.Year).ThenBy(winner => winner.Position ?? int.MaxValue)];
        }

        return challenge;
    }
}
