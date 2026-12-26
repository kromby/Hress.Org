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
}
