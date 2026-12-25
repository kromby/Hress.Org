namespace Ez.Hress.Events.Entities;

/// <summary>The body of a request to answer an event. Who answers comes from the token.</summary>
public class RsvpInput
{
    public string? Answer { get; set; }
}
