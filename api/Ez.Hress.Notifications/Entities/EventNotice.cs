namespace Ez.Hress.Notifications.Entities;

/// <summary>What a notification says about an event (viðburður).</summary>
/// <param name="EventID">The event's id, for the link.</param>
/// <param name="Name">The event's name.</param>
/// <param name="Date">Iceland wall-clock time. The time 00:00 means that no time is set.</param>
/// <param name="Location">Null when not set.</param>
public record EventNotice(int EventID, string? Name, DateTime Date, string? Location);
