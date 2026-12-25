using Ez.Hress.Events.Entities;

namespace Ez.Hress.Events.UseCases;

public interface IEventRsvpDataAccess
{
    /// <summary>Gets the answers to an event, the oldest first. One per member.</summary>
    Task<IList<EventRsvp>> GetRsvps(int eventId);

    /// <summary>Saves a member's answer in place of any earlier one.</summary>
    /// <param name="answer">One of <see cref="RsvpAnswers"/>.</param>
    Task SaveRsvp(int eventId, int userId, string answer, DateTime saved);
}
