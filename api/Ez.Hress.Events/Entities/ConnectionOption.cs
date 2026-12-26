using System.Globalization;

namespace Ez.Hress.Events.Entities;

/// <summary>A Hardhead night or dinner party as it is stored.</summary>
/// <param name="Type">One of <see cref="ConnectionTypes"/>.</param>
/// <param name="Date">Iceland wall-clock time. The time 00:00 means that no time is set.</param>
public record ConnectableNight(string Type, int ID, int Number, DateTime Date, string? Location);

/// <summary>A Hardhead night or dinner party that an event can be connected to.</summary>
public class ConnectionOption : EventConnection
{
    /// <summary>When it is. Null when only the month is known.</summary>
    public DateTime? Date { get; init; }

    /// <summary>The day, or only the month when the day isn't known.</summary>
    public required string DateString { get; init; }

    /// <summary>Null when not set.</summary>
    public string? Location { get; init; }

    /// <param name="today">Midnight at the start of the current day.</param>
    public static ConnectionOption Create(ConnectableNight night, DateTime today)
    {
        // The day of a coming night can be a placeholder until its start time is set, so its page only shows the month.
        var isDayKnown = night.Date <= today || night.Date.TimeOfDay != TimeSpan.Zero;
        return new ConnectionOption
        {
            Type = night.Type,
            ID = night.ID,
            Name = ConnectionTypes.GetName(night.Type, night.Number, night.Date),
            Date = isDayKnown ? night.Date : null,
            DateString = night.Date.ToString(isDayKnown ? "d. MMMM yyyy" : "MMMM yyyy", CultureInfo.GetCultureInfo("is-IS")),
            Location = night.Location,
        };
    }
}
