using Ez.Hress.Chat.Entities;

namespace Ez.Hress.Chat.UseCases;

public interface IChatDataAccess
{
    // The thread's messages that aren't deleted, oldest first, with Text as stored (HTML).
    Task<IList<ChatMessage>> GetMessagesAsync(int threadID);

    // The number of messages that aren't deleted in each of the threads, by thread ID.
    // Threads with no messages, or that are deleted, are left out.
    Task<IDictionary<int, int>> GetMessageCountsAsync(IReadOnlyCollection<int> threadIDs);

    // The newest message that isn't deleted in any of the threads, with Text as stored (HTML),
    // or null if none of them has a message.
    Task<ChatMessage?> GetLatestMessageAsync(IReadOnlyCollection<int> threadIDs);

    // The distinct IDs of users with a message that isn't deleted, inserted at or after 'since',
    // in a thread that isn't deleted under the category.
    Task<IList<int>> GetPosterIDsAsync(int categoryID, DateTime since);

    // A message that isn't deleted, with Text as stored (HTML), or null.
    Task<ChatMessage?> GetMessageAsync(int messageID);

    // Creates a thread in a top-level chat category and returns its ID.
    // Throws KeyNotFoundException if the category doesn't exist.
    Task<int> CreateThreadAsync(int categoryID, string name, int userID, DateTime created);

    // Soft-deletes a thread.
    Task DeleteThreadAsync(int threadID, int userID, DateTime deleted);

    // Adds a message (Text as HTML, and an optional photo) to a thread and marks the thread updated.
    // Returns the message ID. Throws KeyNotFoundException if the thread doesn't exist.
    Task<int> AddMessageAsync(int threadID, int userID, string html, int? imageID, DateTime created);

    // Updates a message's Text (as HTML) and optional photo if it belongs to the thread and author and isn't deleted.
    // Returns false if no matching message was updated.
    Task<bool> UpdateMessageAsync(int threadID, int messageID, int userID, string html, int? imageID, DateTime updated);

    // Soft-deletes a message if it belongs to the thread and author and isn't already deleted.
    // Returns false if no matching message was deleted.
    Task<bool> DeleteMessageAsync(int threadID, int messageID, int userID, DateTime deleted);
}
