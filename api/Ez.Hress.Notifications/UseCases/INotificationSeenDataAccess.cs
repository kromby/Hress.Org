namespace Ez.Hress.Notifications.UseCases;

public interface INotificationSeenDataAccess
{
    Task<DateTime?> GetLastSeenAsync(int userID);
    Task SetLastSeenAsync(int userID, DateTime seen);
    /// <summary>
    /// Remembers that the member has been notified about something they haven't opened since.
    /// Returns false when that was already remembered. Only one of two calls at the same time gets true.
    /// </summary>
    /// <param name="key">What the notification was about, e.g. "event-chat-7".</param>
    Task<bool> TryAddUnopenedAsync(int userID, string key);
    /// <summary>Forgets it, so that the member can be notified again. Does nothing when there is nothing to forget.</summary>
    Task RemoveUnopenedAsync(int userID, string key);
}
