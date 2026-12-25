using Ez.Hress.Events.Entities;
using Microsoft.Extensions.Logging;

namespace Ez.Hress.Events.UseCases;

public class EventInteractor
{
    private const int MaxShownEvents = 20;
    private const int MaxEventsWithNotShown = 50;

    private readonly IEventDataAccess _eventDataAccess;
    private readonly ILogger<EventInteractor> _log;
    private readonly TimeProvider _timeProvider;

    public EventInteractor(IEventDataAccess eventDataAccess, ILogger<EventInteractor> log, TimeProvider? timeProvider = null)
    {
        _eventDataAccess = eventDataAccess;
        _log = log;
        _timeProvider = timeProvider ?? TimeProvider.System;
    }

    // Iceland is on UTC all year, so the UTC day is the Icelandic calendar day.
    private DateTime Today => _timeProvider.GetUtcNow().UtcDateTime.Date;

    /// <summary>Gets the events from today onwards. Logged-out callers only get public events.</summary>
    /// <exception cref="UnauthorizedAccessException">A logged-out caller asked for events that aren't shown yet.</exception>
    public async Task<IList<Event>> GetUpcomingEventsAsync(bool includeNotShown, bool isAuthenticated)
    {
        if (includeNotShown && !isAuthenticated)
            throw new UnauthorizedAccessException("Only logged-in users can list events that aren't shown yet.");

        _log.LogInformation("[{Class}.{Method}] includeNotShown: {IncludeNotShown}, isAuthenticated: {IsAuthenticated}",
            nameof(EventInteractor), nameof(GetUpcomingEventsAsync), includeNotShown, isAuthenticated);

        var top = includeNotShown ? MaxEventsWithNotShown : MaxShownEvents;
        return await _eventDataAccess.GetUpcomingEvents(Today, includeNotShown, isAuthenticated, top);
    }
}
