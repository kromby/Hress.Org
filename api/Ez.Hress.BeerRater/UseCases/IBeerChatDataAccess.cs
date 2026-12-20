using Ez.Hress.BeerRater.Entities;

namespace Ez.Hress.BeerRater.UseCases;

// Chat messages live in the shared Hress chat, not in BeerRater's own storage.
public interface IBeerChatDataAccess
{
    // The thread's messages, oldest first, without deleted ones.
    Task<IList<ChatMessage>> GetMessagesAsync(int threadID);

    // The number of messages in each thread, by thread ID. Threads with no messages are left out.
    Task<IDictionary<int, int>> GetMessageCountsAsync(IReadOnlyCollection<int> threadIDs);

    // The newest message in any of the threads, with the thread it's in, or null if none of them has a message.
    Task<(int ThreadID, ChatMessage Message)?> GetLatestMessageAsync(IReadOnlyCollection<int> threadIDs);

    // The distinct IDs of users who have posted in BeerRater's chat category since the given time (UTC).
    Task<IList<int>> GetPosterIDsAsync(DateTime since);

    // Creates a thread in BeerRater's chat category and returns its ID.
    Task<int> CreateThreadAsync(string name, int userID);

    // Removes a thread nobody has posted to.
    Task DeleteThreadAsync(int threadID, int userID);

    // Posts a plain-text message, an optional photo, or both, and returns it.
    Task<ChatMessage> PostMessageAsync(int threadID, int userID, string text, int? imageID);

    // Edits the author's own message (text, optional photo, or both) in the thread and returns it.
    Task<ChatMessage> EditMessageAsync(int threadID, int messageID, int userID, string text, int? imageID);

    // Soft-deletes the author's own message in the thread.
    Task DeleteMessageAsync(int threadID, int messageID, int userID);

    // Whether the photo exists in the Hress image API.
    Task<bool> ImageExistsAsync(int imageID);
}
