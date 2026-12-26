using Ez.Hress.Events.Entities;
using Microsoft.Extensions.Logging;

namespace Ez.Hress.Events.UseCases;

/// <summary>The connections between events and Hardhead nights or dinner parties. A connection is saved with its event.</summary>
public class EventConnectionInteractor
{
    private readonly IEventConnectionDataAccess _connectionDataAccess;
    private readonly IEventDataAccess _eventDataAccess;
    private readonly ILogger<EventConnectionInteractor> _log;
    private readonly TimeProvider _timeProvider;

    public EventConnectionInteractor(IEventConnectionDataAccess connectionDataAccess, IEventDataAccess eventDataAccess, ILogger<EventConnectionInteractor> log,
        TimeProvider? timeProvider = null)
    {
        _connectionDataAccess = connectionDataAccess;
        _eventDataAccess = eventDataAccess;
        _log = log;
        _timeProvider = timeProvider ?? TimeProvider.System;
    }

    /// <summary>
    /// Gets what an event can be connected to: dinner parties, and Hardhead nights from the last year onwards,
    /// that no other event is connected to. The coming ones are first, the next one at the top, and then the latest.
    /// </summary>
    /// <param name="eventId">The event being changed, or null for a new one.</param>
    public async Task<IList<ConnectionOption>> GetOptionsAsync(int? eventId)
    {
        _log.LogInformation("[{Class}.{Method}] eventId: {EventId}", nameof(EventConnectionInteractor), nameof(GetOptionsAsync), eventId);

        // Iceland is on UTC all year, so the UTC day is the Icelandic calendar day.
        var today = _timeProvider.GetUtcNow().UtcDateTime.Date;
        var nights = await _connectionDataAccess.GetConnectableNights(eventId, today.AddYears(-1));

        return nights.Where(n => n.Date >= today).OrderBy(n => n.Date)
            .Concat(nights.Where(n => n.Date < today).OrderByDescending(n => n.Date))
            .Select(n => ConnectionOption.Create(n, today))
            .ToList();
    }

    /// <summary>Gets the event that is connected to a Hardhead night or dinner party.</summary>
    /// <returns>The event, or null when there is none.</returns>
    public async Task<Event?> GetConnectedEventAsync(int connectedId)
    {
        _log.LogInformation("[{Class}.{Method}] connectedId: {ConnectedId}", nameof(EventConnectionInteractor), nameof(GetConnectedEventAsync), connectedId);

        return await _eventDataAccess.GetConnectedEvent(connectedId);
    }
}
