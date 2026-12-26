namespace Ez.Hress.Chat.Entities;

public record ChatUser(int ID, string Username, int? ImageID);

public record ChatCategory(int ID, string Name, bool IsPublic);

// A chat with a summary of its messages.
public class ChatThread
{
    public int ID { get; set; }

    public string Name { get; set; } = string.Empty;

    public int CategoryID { get; set; }

    public bool IsPublic { get; set; }

    public int CreatedBy { get; set; }

    // When the latest message was written, or the chat was created if it has none.
    public DateTime LastActivity { get; set; }

    public int MessageCount { get; set; }

    // Who wrote the latest message, or created the chat if it has none.
    public ChatUser? LastUser { get; set; }

    // Those who have been given access to a private chat.
    public IReadOnlyCollection<int> MemberIDs { get; set; } = [];
}
