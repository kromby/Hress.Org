using Ez.Hress.MajorEvents.Entities;
using Ez.Hress.Shared.Entities;

namespace Ez.Hress.MajorEvents.UseCases;

public interface IMissionDataAccess
{
    Task<IList<Mission>> GetAllAsync();

    /// <summary>Null when there is no such event, or it isn't a mission.</summary>
    Task<Mission?> GetByIdAsync(int id);

    Task<IList<UserBasicEntity>> GetAttendeesAsync(int id);

    Task<IList<int>> GetPhotoIdsAsync(int id);

    /// <summary>Oldest first, without ratings.</summary>
    Task<IList<MissionComment>> GetCommentsAsync(int id);

    /// <summary>Each user's rating, by user ID.</summary>
    Task<IDictionary<int, int>> GetRatingsAsync(int id);
}
