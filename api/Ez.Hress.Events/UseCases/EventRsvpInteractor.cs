using Ez.Hress.Events.Entities;
using Microsoft.Extensions.Logging;

namespace Ez.Hress.Events.UseCases;

public class EventRsvpInteractor
{
    private readonly IEventDataAccess _eventDataAccess;
    private readonly IEventRsvpDataAccess _rsvpDataAccess;
    private readonly ILogger<EventRsvpInteractor> _log;
    private readonly TimeProvider _timeProvider;

    public EventRsvpInteractor(IEventDataAccess eventDataAccess, IEventRsvpDataAccess rsvpDataAccess, ILogger<EventRsvpInteractor> log, TimeProvider? timeProvider = null)
    {
        _eventDataAccess = eventDataAccess;
        _rsvpDataAccess = rsvpDataAccess;
        _log = log;
        _timeProvider = timeProvider ?? TimeProvider.System;
    }

    /// <summary>Gets the answers to an event.</summary>
    /// <returns>The answers, or null when the event doesn't exist.</returns>
    public async Task<IList<EventRsvp>?> GetRsvpsAsync(int eventId)
    {
        _log.LogInformation("[{Class}.{Method}] eventId: {EventId}", nameof(EventRsvpInteractor), nameof(GetRsvpsAsync), eventId);

        return await _eventDataAccess.GetEvent(eventId) == null ? null : await _rsvpDataAccess.GetRsvps(eventId);
    }

    /// <summary>Saves the member's own answer.</summary>
    /// <returns>All answers to the event after the save, or null when the event doesn't exist.</returns>
    /// <exception cref="ArgumentException">The answer is unknown or the event is over. The message can be shown to the user.</exception>
    public async Task<IList<EventRsvp>?> SaveRsvpAsync(int eventId, string? answer, int userId)
    {
        _log.LogInformation("[{Class}.{Method}] eventId: {EventId}, userId: {UserId}", nameof(EventRsvpInteractor), nameof(SaveRsvpAsync), eventId, userId);

        if (!RsvpAnswers.IsValid(answer))
            throw new ArgumentException("Svarið er ekki gilt.");

        var entity = await _eventDataAccess.GetEvent(eventId);
        if (entity == null)
            return null;

        // Iceland is on UTC all year, so the UTC day is the Icelandic calendar day.
        var now = _timeProvider.GetUtcNow().UtcDateTime;
        if (entity.Date.Date < now.Date)
            throw new ArgumentException("Viðburðurinn er liðinn.");

        await _rsvpDataAccess.SaveRsvp(eventId, userId, answer!, now);
        return await _rsvpDataAccess.GetRsvps(eventId);
    }
}
