using Ez.Hress.Chat.Entities;
using Ez.Hress.Shared.UseCases;
using Microsoft.Extensions.Logging;

namespace Ez.Hress.Chat.UseCases;

public class ChatInteractor
{
    private readonly IChatDataAccess _dataAccess;
    private readonly ImageInteractor _imageInteractor;
    private readonly ILogger<ChatInteractor> _log;

    public ChatInteractor(IChatDataAccess dataAccess, ImageInteractor imageInteractor, ILogger<ChatInteractor> log)
    {
        _dataAccess = dataAccess;
        _imageInteractor = imageInteractor;
        _log = log;
    }

    // Returns the thread's messages oldest first, as plain text.
    public async Task<IList<ChatMessage>> GetMessagesAsync(int threadID)
    {
        _log.LogInformation("[{Class}.{Method}] Getting messages for thread {ThreadID}", nameof(ChatInteractor), nameof(GetMessagesAsync), threadID);

        if (threadID <= 0)
            throw new ArgumentOutOfRangeException(nameof(threadID), threadID, "Thread ID must be a positive number.");

        var messages = await _dataAccess.GetMessagesAsync(threadID);
        foreach (var message in messages)
        {
            message.Text = ChatText.ToPlainText(message.Text);
        }

        return messages;
    }

    // The number of messages in each thread, by thread ID. Threads with no messages are left out.
    public async Task<IDictionary<int, int>> GetMessageCountsAsync(IEnumerable<int> threadIDs)
    {
        var ids = threadIDs.Where(id => id > 0).Distinct().ToList();
        _log.LogInformation("[{Class}.{Method}] Counting messages in {Count} threads", nameof(ChatInteractor), nameof(GetMessageCountsAsync), ids.Count);

        if (ids.Count == 0)
            return new Dictionary<int, int>();

        return await _dataAccess.GetMessageCountsAsync(ids);
    }

    // The newest message in any of the threads, as plain text, or null if none of them has a message.
    public async Task<ChatMessage?> GetLatestMessageAsync(IEnumerable<int> threadIDs)
    {
        var ids = threadIDs.Where(id => id > 0).Distinct().ToList();
        _log.LogInformation("[{Class}.{Method}] Getting the latest message in {Count} threads", nameof(ChatInteractor), nameof(GetLatestMessageAsync), ids.Count);

        if (ids.Count == 0)
            return null;

        var message = await _dataAccess.GetLatestMessageAsync(ids);
        if (message != null)
            message.Text = ChatText.ToPlainText(message.Text);

        return message;
    }

    // The distinct IDs of users who have posted in the category's threads since the given time.
    public async Task<IList<int>> GetPosterIDsAsync(int categoryID, DateTime since)
    {
        _log.LogInformation("[{Class}.{Method}] Getting posters in category {CategoryID} since {Since}", nameof(ChatInteractor), nameof(GetPosterIDsAsync), categoryID, since);

        if (categoryID <= 0)
            throw new ArgumentOutOfRangeException(nameof(categoryID), categoryID, "Category ID must be a positive number.");

        return await _dataAccess.GetPosterIDsAsync(categoryID, since);
    }

    public async Task<int> CreateThreadAsync(int categoryID, string name, int userID)
    {
        _log.LogInformation("[{Class}.{Method}] User {UserID} creates thread '{Name}' in category {CategoryID}", nameof(ChatInteractor), nameof(CreateThreadAsync), userID, name, categoryID);

        if (categoryID <= 0)
            throw new ArgumentOutOfRangeException(nameof(categoryID), categoryID, "Category ID must be a positive number.");
        if (string.IsNullOrWhiteSpace(name))
            throw new ArgumentException("Thread name is required.", nameof(name));

        return await _dataAccess.CreateThreadAsync(categoryID, name.Trim(), userID, DateTime.UtcNow);
    }

    public async Task DeleteThreadAsync(int threadID, int userID)
    {
        _log.LogInformation("[{Class}.{Method}] User {UserID} deletes thread {ThreadID}", nameof(ChatInteractor), nameof(DeleteThreadAsync), userID, threadID);

        await _dataAccess.DeleteThreadAsync(threadID, userID, DateTime.UtcNow);
    }

    // Checks a new message without saving it, and returns the trimmed text. Throws ArgumentException
    // for an invalid one. Lets a caller check the first message before creating its thread.
    public async Task<string> ValidateMessageAsync(string? text, int? imageID)
    {
        if (imageID <= 0)
            throw new ArgumentOutOfRangeException(nameof(imageID), imageID, "Image ID must be a positive number.");
        var plainText = ChatText.Validate(text, allowEmpty: imageID != null);
        if (imageID != null && !await _imageInteractor.ImageExistsAsync(imageID.Value))
            throw new ArgumentException($"Image {imageID} not found.", nameof(imageID));

        return plainText;
    }

    // Posts a plain-text message, an optional photo, or both, and returns it as plain text.
    // A message with a photo may have no text.
    public async Task<ChatMessage> PostMessageAsync(int threadID, int userID, string? text, int? imageID = null)
    {
        _log.LogInformation("[{Class}.{Method}] User {UserID} posts to thread {ThreadID}", nameof(ChatInteractor), nameof(PostMessageAsync), userID, threadID);

        if (threadID <= 0)
            throw new ArgumentOutOfRangeException(nameof(threadID), threadID, "Thread ID must be a positive number.");
        var plainText = await ValidateMessageAsync(text, imageID);

        var messageID = await _dataAccess.AddMessageAsync(threadID, userID, ChatText.ToStoredHtml(plainText), imageID, DateTime.UtcNow);
        var message = await _dataAccess.GetMessageAsync(messageID)
            ?? throw new InvalidOperationException($"Message {messageID} was not found after it was saved.");

        message.Text = ChatText.ToPlainText(message.Text);
        return message;
    }

    // Edits the author's own message (text, optional photo, or both) in the thread and returns it as plain text.
    // A message with a photo may have no text.
    public async Task<ChatMessage> EditMessageAsync(int threadID, int messageID, int userID, string? text, int? imageID = null)
    {
        _log.LogInformation("[{Class}.{Method}] User {UserID} edits message {MessageID} in thread {ThreadID}", nameof(ChatInteractor), nameof(EditMessageAsync), userID, messageID, threadID);

        if (threadID <= 0)
            throw new ArgumentOutOfRangeException(nameof(threadID), threadID, "Thread ID must be a positive number.");
        if (messageID <= 0)
            throw new ArgumentOutOfRangeException(nameof(messageID), messageID, "Message ID must be a positive number.");
        if (imageID <= 0)
            throw new ArgumentOutOfRangeException(nameof(imageID), imageID, "Image ID must be a positive number.");

        var plainText = ChatText.Validate(text, allowEmpty: imageID != null);

        var existing = await _dataAccess.GetMessageAsync(messageID);
        if (existing == null || existing.ThreadID != threadID)
            throw new KeyNotFoundException($"Message {messageID} not found.");
        if (existing.UserID != userID)
            throw new UnauthorizedAccessException("You can only edit your own messages.");

        if (imageID != null && imageID != existing.ImageID && !await _imageInteractor.ImageExistsAsync(imageID.Value))
            throw new ArgumentException($"Image {imageID} not found.", nameof(imageID));

        var updated = await _dataAccess.UpdateMessageAsync(threadID, messageID, userID, ChatText.ToStoredHtml(plainText), imageID, DateTime.UtcNow);
        if (!updated)
            throw new KeyNotFoundException($"Message {messageID} not found.");

        var message = await _dataAccess.GetMessageAsync(messageID)
            ?? throw new InvalidOperationException($"Message {messageID} was not found after it was updated.");

        message.Text = ChatText.ToPlainText(message.Text);
        return message;
    }

    // Soft-deletes the author's own message in the thread.
    public async Task DeleteMessageAsync(int threadID, int messageID, int userID)
    {
        _log.LogInformation("[{Class}.{Method}] User {UserID} deletes message {MessageID} in thread {ThreadID}", nameof(ChatInteractor), nameof(DeleteMessageAsync), userID, messageID, threadID);

        if (threadID <= 0)
            throw new ArgumentOutOfRangeException(nameof(threadID), threadID, "Thread ID must be a positive number.");
        if (messageID <= 0)
            throw new ArgumentOutOfRangeException(nameof(messageID), messageID, "Message ID must be a positive number.");

        var existing = await _dataAccess.GetMessageAsync(messageID);
        if (existing == null || existing.ThreadID != threadID)
            throw new KeyNotFoundException($"Message {messageID} not found.");
        if (existing.UserID != userID)
            throw new UnauthorizedAccessException("You can only delete your own messages.");

        var deleted = await _dataAccess.DeleteMessageAsync(threadID, messageID, userID, DateTime.UtcNow);
        if (!deleted)
            throw new KeyNotFoundException($"Message {messageID} not found.");
    }
}
