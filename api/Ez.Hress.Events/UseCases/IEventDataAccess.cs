using Ez.Hress.Events.Entities;

namespace Ez.Hress.Events.UseCases;

public interface IEventDataAccess
{
    /// <summary>Gets events dated <paramref name="today"/> or later, in date order.</summary>
    /// <param name="today">Midnight at the start of the current day.</param>
    /// <param name="includeNotShown">Also return events whose shown-from date hasn't come.</param>
    /// <param name="top">The most events to return.</param>
    Task<IList<Event>> GetUpcomingEvents(DateTime today, bool includeNotShown, int top);

    /// <summary>Gets a single event, whatever its date, including who created it, its shown-from date and what it is connected to.</summary>
    /// <returns>The event, or null when no upcoming-event row has this id.</returns>
    Task<Event?> GetEvent(int id);

    /// <summary>
    /// Gets the events that are on <paramref name="day"/>, and the later ones that are first listed on that day,
    /// including who created them and when, their shown-from dates and when
    /// those were saved, and what they are connected to.
    /// </summary>
    /// <param name="day">Midnight at the start of the day.</param>
    Task<IList<Event>> GetEventsToNotify(DateTime day);

    /// <summary>Gets the event that is connected to a Hardhead night or dinner party.</summary>
    /// <returns>The event, or null when there is none.</returns>
    Task<Event?> GetConnectedEvent(int connectedId);

    /// <summary>Saves a new event with its texts and dates. Either everything is saved or nothing.</summary>
    /// <returns>The id of the new event.</returns>
    /// <exception cref="ArgumentException">What it is connected to doesn't exist, or is connected to another event.</exception>
    Task<int> CreateEvent(Event entity);

    /// <summary>
    /// Saves the texts and dates of an existing event, and removes the texts that are null.
    /// Either everything is saved or nothing.
    /// </summary>
    /// <returns>False when no upcoming-event row has this id.</returns>
    /// <exception cref="ArgumentException">What it is connected to doesn't exist, or is connected to another event.</exception>
    Task<bool> UpdateEvent(Event entity);
}
