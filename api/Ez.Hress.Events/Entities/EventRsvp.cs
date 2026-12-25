using Ez.Hress.Shared.Entities;

namespace Ez.Hress.Events.Entities;

/// <summary>A member's answer to whether they are coming to an event.</summary>
public class EventRsvp
{
    public required UserBasicEntity User { get; init; }

    /// <summary>One of <see cref="RsvpAnswers"/>.</summary>
    public required string Answer { get; init; }

    /// <summary>When the answer was given or last changed.</summary>
    public DateTime Answered { get; init; }
}

public static class RsvpAnswers
{
    public const string Yes = "yes";
    public const string Maybe = "maybe";
    public const string No = "no";

    public static bool IsValid(string? answer) => answer is Yes or Maybe or No;
}
