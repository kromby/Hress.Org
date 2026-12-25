namespace Ez.Hress.Events.Entities;

/// <summary>What a user fills in to create or change an event, before validation.</summary>
public class EventInput
{
    public string? Name { get; set; }

    public string? Description { get; set; }

    public string? Location { get; set; }

    public string? Link { get; set; }

    /// <summary>Iceland wall-clock time with no zone, such as "2026-11-20T20:00:00". The time 00:00 means that no time is set.</summary>
    public string? Date { get; set; }

    /// <summary>How many days before the event it is first listed. Null means the default.</summary>
    public int? DaysShownBefore { get; set; }

    /// <summary>Null means public.</summary>
    public bool? IsPublic { get; set; }
}
