using Ez.Hress.Events.Entities;

namespace Ez.Hress.Events.UseCases;

public interface IEventConnectionDataAccess
{
    /// <summary>Gets the Hardhead nights and dinner parties that no event other than this one is connected to.</summary>
    /// <param name="eventId">Null for a new event.</param>
    /// <param name="nightsFrom">Leaves out Hardhead nights before this day. Dinner parties are few, so all of them are returned.</param>
    Task<IList<ConnectableNight>> GetConnectableNights(int? eventId, DateTime nightsFrom);

    /// <summary>Gets the hosts and guests of Hardhead nights from one time until another. Each of them once.</summary>
    /// <param name="to">Leaves out nights at this time or later.</param>
    Task<IList<int>> GetHardheadAttendeeIds(DateTime from, DateTime to);
}
