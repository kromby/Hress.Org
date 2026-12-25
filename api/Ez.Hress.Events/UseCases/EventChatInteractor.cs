using Ez.Hress.Chat.Entities;
using Ez.Hress.Chat.UseCases;
using Ez.Hress.Events.Entities;
using Microsoft.Extensions.Logging;

namespace Ez.Hress.Events.UseCases;

/// <summary>The chat about an event. It stays open after the event.</summary>
public class EventChatInteractor
{
    public const string CategorySetting = "Ez.Hress.Events.ChatCategoryID";

    private readonly IEventDataAccess _eventDataAccess;
    private readonly IEventChatDataAccess _threadDataAccess;
    private readonly ChatInteractor _chatInteractor;
    private readonly int _categoryId;
    private readonly ILogger<EventChatInteractor> _log;

    /// <param name="categoryId">The chat category for events (adm_Component), from the app setting <see cref="CategorySetting"/>.</param>
    public EventChatInteractor(IEventDataAccess eventDataAccess, IEventChatDataAccess threadDataAccess, ChatInteractor chatInteractor, int categoryId, ILogger<EventChatInteractor> log)
    {
        _eventDataAccess = eventDataAccess;
        _threadDataAccess = threadDataAccess;
        _chatInteractor = chatInteractor;
        _categoryId = categoryId;
        _log = log;
    }

    /// <summary>Gets the messages about an event, oldest first.</summary>
    /// <exception cref="KeyNotFoundException">The event doesn't exist.</exception>
    public async Task<IList<EventMessage>> GetMessagesAsync(int eventId)
    {
        _log.LogInformation("[{Class}.{Method}] eventId: {EventId}", nameof(EventChatInteractor), nameof(GetMessagesAsync), eventId);

        await GetEventAsync(eventId);

        // The thread is created with the first message.
        var threadId = await _threadDataAccess.GetThreadId(eventId);
        if (threadId == null)
            return [];

        var messages = await _chatInteractor.GetMessagesAsync(threadId.Value);
        return messages.Select(ToEventMessage).ToList();
    }

    /// <summary>Posts a message with text, a photo, or both.</summary>
    /// <exception cref="ArgumentException">The message is empty or too long, or the photo doesn't exist.</exception>
    /// <exception cref="KeyNotFoundException">The event doesn't exist.</exception>
    public async Task<EventMessage> PostMessageAsync(int eventId, int userId, string? text, int? imageId)
    {
        _log.LogInformation("[{Class}.{Method}] eventId: {EventId}, userId: {UserId}", nameof(EventChatInteractor), nameof(PostMessageAsync), eventId, userId);

        var entity = await GetEventAsync(eventId);
        // Checked first, so that an invalid message doesn't leave an empty thread.
        await _chatInteractor.ValidateMessageAsync(text, imageId);

        var threadId = await GetOrCreateThreadAsync(entity, userId);
        return ToEventMessage(await _chatInteractor.PostMessageAsync(threadId, userId, text, imageId));
    }

    /// <summary>Changes the member's own message.</summary>
    /// <exception cref="ArgumentException">The message is empty or too long, or the photo doesn't exist.</exception>
    /// <exception cref="KeyNotFoundException">The event doesn't exist, or the message isn't about it.</exception>
    /// <exception cref="UnauthorizedAccessException">Someone else wrote the message.</exception>
    public async Task<EventMessage> EditMessageAsync(int eventId, int messageId, int userId, string? text, int? imageId)
    {
        _log.LogInformation("[{Class}.{Method}] eventId: {EventId}, messageId: {MessageId}, userId: {UserId}", nameof(EventChatInteractor), nameof(EditMessageAsync), eventId, messageId, userId);

        var threadId = await GetThreadOfMessageAsync(eventId, messageId);
        return ToEventMessage(await _chatInteractor.EditMessageAsync(threadId, messageId, userId, text, imageId));
    }

    /// <summary>Deletes the member's own message.</summary>
    /// <exception cref="KeyNotFoundException">The event doesn't exist, or the message isn't about it.</exception>
    /// <exception cref="UnauthorizedAccessException">Someone else wrote the message.</exception>
    public async Task DeleteMessageAsync(int eventId, int messageId, int userId)
    {
        _log.LogInformation("[{Class}.{Method}] eventId: {EventId}, messageId: {MessageId}, userId: {UserId}", nameof(EventChatInteractor), nameof(DeleteMessageAsync), eventId, messageId, userId);

        var threadId = await GetThreadOfMessageAsync(eventId, messageId);
        await _chatInteractor.DeleteMessageAsync(threadId, messageId, userId);
    }

    private async Task<Event> GetEventAsync(int eventId) =>
        await _eventDataAccess.GetEvent(eventId) ?? throw new KeyNotFoundException($"Event {eventId} not found.");

    // The chat module checks that the message is in this thread, so a message from another chat can't be reached.
    private async Task<int> GetThreadOfMessageAsync(int eventId, int messageId)
    {
        await GetEventAsync(eventId);
        return await _threadDataAccess.GetThreadId(eventId) ?? throw new KeyNotFoundException($"Message {messageId} not found.");
    }

    private async Task<int> GetOrCreateThreadAsync(Event entity, int userId)
    {
        var threadId = await _threadDataAccess.GetThreadId(entity.ID);
        if (threadId != null)
            return threadId.Value;

        var newThreadId = await CreateThreadAsync(entity, userId);
        if (await _threadDataAccess.TrySetThreadId(entity.ID, newThreadId))
            return newThreadId;

        // Another member's first message got there first: remove the empty thread and use theirs.
        _log.LogInformation("[{Class}.{Method}] Event {EventId} got a thread at the same time, removing thread {ThreadId}", nameof(EventChatInteractor), nameof(GetOrCreateThreadAsync), entity.ID, newThreadId);
        try
        {
            await _chatInteractor.DeleteThreadAsync(newThreadId, userId);
        }
        catch (Exception ex)
        {
            // An empty thread does no harm, so the message is still posted.
            _log.LogWarning(ex, "[{Class}.{Method}] Could not remove the empty thread {ThreadId}", nameof(EventChatInteractor), nameof(GetOrCreateThreadAsync), newThreadId);
        }

        return await _threadDataAccess.GetThreadId(entity.ID)
            ?? throw new InvalidOperationException($"The chat thread of event {entity.ID} was not found.");
    }

    private async Task<int> CreateThreadAsync(Event entity, int userId)
    {
        // A missing category is a configuration error, not a bad request or an unknown event.
        if (_categoryId <= 0)
            throw new InvalidOperationException($"App setting '{CategorySetting}' is not set.");

        var name = string.IsNullOrWhiteSpace(entity.Name) ? $"Viðburður {entity.ID}" : entity.Name;
        try
        {
            return await _chatInteractor.CreateThreadAsync(_categoryId, name, userId);
        }
        catch (KeyNotFoundException ex)
        {
            throw new InvalidOperationException($"App setting '{CategorySetting}' doesn't point to a chat category.", ex);
        }
    }

    private static EventMessage ToEventMessage(ChatMessage message) => new()
    {
        ID = message.ID,
        UserID = message.UserID,
        Username = message.Username,
        AuthorImageID = message.AuthorImageID,
        Text = message.Text,
        ImageID = message.ImageID,
        Created = message.Inserted,
        Edited = message.Updated,
    };
}
