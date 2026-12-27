using Ez.Hress.MajorEvents.Entities;

namespace Ez.Hress.MajorEvents.UseCases;

public interface IHressGameDataAccess
{
    Task<IList<HressGame>> GetGamesAsync();

    /// <summary>Without albums. Null when there is no such event, or it isn't a Hressleikur.</summary>
    Task<HressGame?> GetGameAsync(int id);

    Task<IList<HressGameAlbum>> GetAlbumsAsync(int gameId);

    Task<IList<HressGameChallenge>> GetChallengesAsync();

    /// <summary>Without winners. Null when there is no such event, or it isn't a challenge.</summary>
    Task<HressGameChallenge?> GetChallengeAsync(int id);

    Task<IList<HressGameWinner>> GetWinnersAsync(int challengeId);
}
