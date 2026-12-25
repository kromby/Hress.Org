namespace Ez.Hress.Events.Entities;

/// <summary>A message in the chat about an event. It has the same fields as a message in the beer chat.</summary>
public class EventMessage
{
    public int ID { get; init; }

    public int UserID { get; init; }

    public required string Username { get; init; }

    /// <summary>The author's profile photo in the image API, if they have one.</summary>
    public int? AuthorImageID { get; init; }

    /// <summary>Plain text, with line breaks as newlines.</summary>
    public required string Text { get; init; }

    /// <summary>A photo in the image API, if the message has one.</summary>
    public int? ImageID { get; init; }

    public DateTime Created { get; init; }

    public DateTime? Edited { get; init; }
}
