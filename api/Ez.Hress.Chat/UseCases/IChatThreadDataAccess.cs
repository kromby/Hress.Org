using Ez.Hress.Chat.Entities;

namespace Ez.Hress.Chat.UseCases;

public interface IChatThreadDataAccess
{
    // The categories that aren't deleted.
    Task<IList<ChatCategory>> GetCategoriesAsync();

    // All chats that aren't deleted, also private ones: the caller checks who may see them.
    Task<IList<ChatThread>> GetThreadsAsync();

    // A chat that isn't deleted, or null. Also a private one, as above.
    Task<ChatThread?> GetThreadAsync(int threadID);

    // Messages where every word occurs in at least one of its forms, in chats that aren't deleted.
    // The forms are matched against the stored HTML, so a hit can also be in the markup.
    Task<IList<ChatMessageText>> FindMessagesAsync(IReadOnlyList<IReadOnlyList<string>> words);

    // Creates a chat that's open to all members and returns its ID.
    // Throws KeyNotFoundException unless the category is a public one.
    Task<int> CreatePublicThreadAsync(int categoryID, string name, int userID, DateTime created);

    // The newest messages that aren't deleted, or the newest ones before a message in the same chat,
    // newest first and with Text as stored (HTML). The message itself may have been deleted.
    Task<IList<ChatMessage>> GetMessagesBeforeAsync(int threadID, int? beforeMessageID, int count);
}
