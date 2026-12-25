namespace Ez.Hress.Events.Entities;

/// <summary>A new or changed message: text, a photo, or both.</summary>
public class EventMessageInput
{
    public string? Text { get; set; }

    /// <summary>A photo that has already been uploaded to the image API.</summary>
    public int? ImageID { get; set; }
}
