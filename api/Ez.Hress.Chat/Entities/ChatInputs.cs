namespace Ez.Hress.Chat.Entities;

// A new chat.
public class ChatInput
{
    public string? Name { get; set; }

    public int CategoryID { get; set; }
}

// A new or changed message: text, a photo that's already in the image API, or both.
public class ChatMessageInput
{
    public string? Text { get; set; }

    public int? ImageID { get; set; }
}
