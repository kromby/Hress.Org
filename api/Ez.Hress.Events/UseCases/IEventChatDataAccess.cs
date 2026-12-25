namespace Ez.Hress.Events.UseCases;

/// <summary>Connects an event to its chat thread. The messages are in the shared chat module.</summary>
public interface IEventChatDataAccess
{
    /// <summary>Gets the event's chat thread.</summary>
    /// <returns>The thread, or null when nobody has written about the event.</returns>
    Task<int?> GetThreadId(int eventId);

    /// <summary>Saves the event's chat thread, unless it already has one.</summary>
    /// <returns>False, without saving, when the event already has a thread.</returns>
    Task<bool> TrySetThreadId(int eventId, int threadId);
}
