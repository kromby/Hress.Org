using Ez.Hress.Notifications.Entities;
using Ez.Hress.Shared.Entities;
using System.Globalization;

namespace Ez.Hress.Events.Entities;

/// <summary>An upcoming event (viðburður). Dates are Iceland wall-clock time, with no zone.</summary>
public class Event : EntityBase<int>
{
    /// <summary>Where the event is held. Null when not set.</summary>
    public string? Location { get; set; }

    /// <summary>A web address, or a path on hress.org. Null when not set.</summary>
    public string? Link { get; set; }

    /// <summary>When the event is. The time 00:00 means that no time is set.</summary>
    public DateTime Date { get; set; }

    /// <summary>Start time as "20:00". Null when no time is set.</summary>
    public string? StartTimeString => Date is { Hour: 0, Minute: 0 } ? null : Date.ToString("HH:mm", CultureInfo.InvariantCulture);

    /// <summary>The day the event is first listed. Not set in the list of upcoming events.</summary>
    public DateTime? ShownFrom { get; set; }

    /// <summary>When <see cref="ShownFrom"/> got its current value. Only set for the daily notifications.</summary>
    public DateTime? ShownFromSaved { get; set; }

    /// <summary>The Hardhead night or dinner party it is connected to. Null when there is none. Not set in lists of events.</summary>
    public EventConnection? ConnectedTo { get; set; }

    public EventNotice ToNotice() => new(ID, Name, Date, Location);
}
