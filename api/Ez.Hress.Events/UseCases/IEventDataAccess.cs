using Ez.Hress.Events.Entities;

namespace Ez.Hress.Events.UseCases;

public interface IEventDataAccess
{
    /// <summary>Gets events dated <paramref name="today"/> or later, in date order.</summary>
    /// <param name="today">Midnight at the start of the current day.</param>
    /// <param name="includeNotShown">Also return events whose shown-from date hasn't come.</param>
    /// <param name="includePrivate">Also return events that aren't public.</param>
    /// <param name="top">The most events to return.</param>
    Task<IList<Event>> GetUpcomingEvents(DateTime today, bool includeNotShown, bool includePrivate, int top);

    /// <summary>Gets a single event, whatever its date, including who created it and its shown-from date.</summary>
    /// <returns>The event, or null when no upcoming-event row has this id.</returns>
    Task<Event?> GetEvent(int id);

    /// <summary>Saves a new event with its texts and dates. Either everything is saved or nothing.</summary>
    /// <returns>The id of the new event.</returns>
    Task<int> CreateEvent(Event entity);

    /// <summary>
    /// Saves the visibility, texts and dates of an existing event, and removes the texts that are null.
    /// Either everything is saved or nothing.
    /// </summary>
    /// <returns>False when no upcoming-event row has this id.</returns>
    Task<bool> UpdateEvent(Event entity);
}
