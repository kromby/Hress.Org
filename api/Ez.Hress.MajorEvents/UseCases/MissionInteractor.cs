using Ez.Hress.MajorEvents.Entities;
using Ez.Hress.Shared.Entities;
using Microsoft.Extensions.Logging;

namespace Ez.Hress.MajorEvents.UseCases;

public class MissionInteractor
{
    private const string _class = nameof(MissionInteractor);
    private readonly IMissionDataAccess _missionDataAccess;
    private readonly ILogger<MissionInteractor> _log;

    public MissionInteractor(IMissionDataAccess missionDataAccess, ILogger<MissionInteractor> log)
    {
        _missionDataAccess = missionDataAccess;
        _log = log;
    }

    /// <summary>All visits, highest number first.</summary>
    public async Task<IList<Mission>> GetMissionsAsync()
    {
        _log.LogInformation("[{Class}.{Method}] Getting all missions", _class, nameof(GetMissionsAsync));

        var missions = await _missionDataAccess.GetAllAsync();
        return [.. missions.OrderByDescending(mission => mission.Number)];
    }

    /// <summary>One visit in full, or null when it doesn't exist.</summary>
    public async Task<MissionDetails?> GetMissionAsync(int id)
    {
        _log.LogInformation("[{Class}.{Method}] ID: {ID}", _class, nameof(GetMissionAsync), id);

        var mission = await _missionDataAccess.GetByIdAsync(id);
        if (mission == null)
            return null;

        var attendees = _missionDataAccess.GetAttendeesAsync(id);
        var photoIds = _missionDataAccess.GetPhotoIdsAsync(id);
        var comments = _missionDataAccess.GetCommentsAsync(id);
        var ratings = _missionDataAccess.GetRatingsAsync(id);
        await Task.WhenAll(attendees, photoIds, comments, ratings);

        foreach (var comment in await comments)
            comment.Rating = (await ratings).TryGetValue(comment.User.ID, out var rating) ? rating : 0;

        return new MissionDetails
        {
            Mission = mission,
            Attendees = await attendees,
            Photos = [.. (await photoIds).Select(photoId => new HrefEntity { ID = photoId, Href = $"/api/images/{photoId}/content" })],
            Comments = await comments
        };
    }
}
