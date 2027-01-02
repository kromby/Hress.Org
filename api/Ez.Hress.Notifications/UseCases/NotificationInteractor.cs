using Ez.Hress.Notifications.Entities;
using Microsoft.Extensions.Logging;
using System.Globalization;

namespace Ez.Hress.Notifications.UseCases;

public class NotificationInteractor(
    INotificationDataAccess notifications,
    INotificationSeenDataAccess seen,
    IPushSubscriptionDataAccess subscriptions,
    IPushQueue queue,
    ILogger<NotificationInteractor> log)
{
    public const int TitleMaxLength = 100;

    public async Task<Notification> NotifyNewsCreatedAsync(int newsID, string newsTitle)
    {
        log.LogInformation("[{Class}.{Method}] Creating notification for news {NewsID}", nameof(NotificationInteractor), nameof(NotifyNewsCreatedAsync), newsID);
        if (newsID <= 0)
        {
            throw new ArgumentException("News ID must be positive", nameof(newsID));
        }

        var title = Truncate(newsTitle ?? "");

        var saved = await notifications.SaveAsync(new Notification
        {
            Type = NotificationTypes.News,
            Title = title,
            Link = $"/news/{newsID}",
            RecipientUserID = null,
            Created = DateTime.UtcNow
        });
        await queue.EnqueueAsync(saved.ID);
        return saved;
    }

    /// <summary>
    /// Tells each recipient that <paramref name="commenterName"/> commented on news <paramref name="newsID"/>,
    /// titled "{commenterName} skrifaði athugasemd við „{newsTitle}“". One notification per distinct recipient,
    /// deduplicated with Key = "newsComment-{commentID}" via SaveIfNewAsync. A recipient that fails is logged and
    /// skipped. Returns how many notifications were queued.
    /// </summary>
    public async Task<int> NotifyNewsCommentAsync(
        int newsID,
        string newsTitle,
        int commentID,
        string commenterName,
        IEnumerable<int> recipientUserIDs,
        DateTime? created = null)
    {
        log.LogInformation("[{Class}.{Method}] Notifying about comment {CommentID} on news {NewsID}",
            nameof(NotificationInteractor), nameof(NotifyNewsCommentAsync), commentID, newsID);

        if (newsID <= 0)
        {
            throw new ArgumentException("News ID must be positive", nameof(newsID));
        }

        if (commentID <= 0)
        {
            throw new ArgumentException("Comment ID must be positive", nameof(commentID));
        }

        var name = CollapseWhitespace(commenterName);
        var cleanNewsTitle = CollapseWhitespace(newsTitle);
        var rawTitle = string.IsNullOrEmpty(name)
            ? $"Ný athugasemd við „{cleanNewsTitle}“"
            : $"{name} skrifaði athugasemd við „{cleanNewsTitle}“";
        var title = Truncate(rawTitle);
        var link = $"/news/{newsID}";
        var key = $"{NotificationTypes.NewsComment}-{commentID}";
        var timestamp = created.HasValue
            ? DateTime.SpecifyKind(created.Value.ToUniversalTime(), DateTimeKind.Utc)
            : DateTime.UtcNow;
        var recipients = recipientUserIDs.Where(id => id > 0).Distinct().ToList();

        var results = await Task.WhenAll(recipients.Select(async userID =>
        {
            try
            {
                var saved = await notifications.SaveIfNewAsync(new Notification
                {
                    Type = NotificationTypes.NewsComment,
                    Title = title,
                    Link = link,
                    RecipientUserID = userID,
                    Key = key,
                    Created = timestamp
                });
                if (saved == null)
                {
                    return false;
                }
                await queue.EnqueueAsync(saved.ID);
                return true;
            }
            catch (Exception ex)
            {
                log.LogWarning(ex, "[{Class}.{Method}] Notifying user {UserID} about comment {CommentID} on news {NewsID} failed",
                    nameof(NotificationInteractor), nameof(NotifyNewsCommentAsync), userID, commentID, newsID);
                return false;
            }
        }));

        var queued = results.Count(r => r);
        log.LogInformation("[{Class}.{Method}] Queued {Queued} of {Count} notifications for comment {CommentID} on news {NewsID}",
            nameof(NotificationInteractor), nameof(NotifyNewsCommentAsync), queued, recipients.Count, commentID, newsID);
        return queued;
    }

    /// <summary>
    /// Tells everyone except <paramref name="addedByUserID"/> that beer <paramref name="beerID"/> was added to
    /// the Ölrýnir season, titled "{name} · {producer}". One shared notification that the adder doesn't see.
    /// </summary>
    public async Task<Notification> NotifyBeerAddedAsync(string beerID, string name, string producer, int addedByUserID)
    {
        log.LogInformation("[{Class}.{Method}] Creating notification for beer '{BeerID}'", nameof(NotificationInteractor), nameof(NotifyBeerAddedAsync), beerID);
        if (string.IsNullOrWhiteSpace(beerID))
        {
            throw new ArgumentException("Beer ID is required", nameof(beerID));
        }

        var title = (name ?? "").Trim();
        if (!string.IsNullOrWhiteSpace(producer))
        {
            title += $" · {producer.Trim()}";
        }

        var saved = await notifications.SaveAsync(new Notification
        {
            Type = NotificationTypes.Beer,
            Title = Truncate(title),
            Link = BeerLink(beerID),
            RecipientUserID = null,
            ExcludedUserID = addedByUserID > 0 ? addedByUserID : null,
            Created = DateTime.UtcNow
        });
        await queue.EnqueueAsync(saved.ID);
        return saved;
    }

    /// <summary>
    /// Tells each recipient that <paramref name="username"/> commented on beer <paramref name="beerID"/> in Ölrýnir,
    /// titled "{username} um {beerName}: {text}" with line breaks collapsed. One notification per recipient, saved
    /// and queued in parallel. A recipient that fails is logged and skipped. Returns how many notifications were queued.
    /// </summary>
    public async Task<int> NotifyBeerCommentAsync(string beerID, string beerName, string username, string text, IEnumerable<int> recipientUserIDs)
    {
        log.LogInformation("[{Class}.{Method}] Notifying about a comment on beer '{BeerID}'", nameof(NotificationInteractor), nameof(NotifyBeerCommentAsync), beerID);
        if (string.IsNullOrWhiteSpace(beerID))
        {
            throw new ArgumentException("Beer ID is required", nameof(beerID));
        }

        var title = Truncate($"{CollapseWhitespace(username)} um {CollapseWhitespace(beerName)}: {CollapseWhitespace(text)}");
        var link = BeerLink(beerID);
        var created = DateTime.UtcNow;
        var recipients = recipientUserIDs.Where(id => id > 0).Distinct().ToList();

        var results = await Task.WhenAll(recipients.Select(async userID =>
        {
            try
            {
                var saved = await notifications.SaveAsync(new Notification
                {
                    Type = NotificationTypes.BeerChat,
                    Title = title,
                    Link = link,
                    RecipientUserID = userID,
                    Created = created
                });
                await queue.EnqueueAsync(saved.ID);
                return true;
            }
            catch (Exception ex)
            {
                log.LogWarning(ex, "[{Class}.{Method}] Notifying user {UserID} about beer '{BeerID}' failed", nameof(NotificationInteractor), nameof(NotifyBeerCommentAsync), userID, beerID);
                return false;
            }
        }));

        var queued = results.Count(r => r);
        log.LogInformation("[{Class}.{Method}] Queued {Queued} of {Count} notifications for beer '{BeerID}'", nameof(NotificationInteractor), nameof(NotifyBeerCommentAsync), queued, recipients.Count, beerID);
        return queued;
    }

    /// <summary>
    /// Tells everyone except the rater that <paramref name="beerName"/> got its first rating in the season,
    /// e.g. "Jónsi gaf Jóla Gull fyrstu einkunn". The stars are left out so the first score doesn't sway anyone.
    /// </summary>
    public async Task<Notification> NotifyBeerFirstRatedAsync(string beerID, string beerName, string? username, int ratedByUserID)
    {
        log.LogInformation("[{Class}.{Method}] Creating first-rating notification for beer '{BeerID}'", nameof(NotificationInteractor), nameof(NotifyBeerFirstRatedAsync), beerID);
        if (string.IsNullOrWhiteSpace(beerID))
        {
            throw new ArgumentException("Beer ID is required", nameof(beerID));
        }

        var name = (beerName ?? "").Trim();
        var title = string.IsNullOrWhiteSpace(username)
            ? $"{name} fékk fyrstu einkunn"
            : $"{username.Trim()} gaf {name} fyrstu einkunn";

        var saved = await notifications.SaveAsync(new Notification
        {
            Type = NotificationTypes.BeerRated,
            Title = Truncate(title),
            Link = BeerLink(beerID),
            RecipientUserID = null,
            ExcludedUserID = ratedByUserID > 0 ? ratedByUserID : null,
            Created = DateTime.UtcNow
        });
        await queue.EnqueueAsync(saved.ID);
        return saved;
    }

    /// <summary>Time of day (UTC, which is also Iceland's time) the daily event notifications are stamped with.</summary>
    public static readonly TimeSpan EventJobTime = TimeSpan.FromHours(9);

    /// <summary>
    /// Tells everyone except <paramref name="excludedUserID"/> about an event that has just been saved and is already
    /// shown on the front page, e.g. "Þorrablót · 14. janúar kl. 19:00".
    /// </summary>
    public async Task NotifyEventShownAsync(EventNotice notice, int excludedUserID)
    {
        LogAndCheckEvent(nameof(NotifyEventShownAsync), notice);
        var saved = await notifications.SaveAsync(CreateEventNotification(notice, NotificationTypes.Event, ShownTitle(notice), DateTime.UtcNow, excludedUserID));
        await queue.EnqueueAsync(saved.ID);
    }

    /// <summary>
    /// The same as <see cref="NotifyEventShownAsync"/>, for the daily job on the day the event is first shown.
    /// Running it again for the same day sends nothing new. Returns whether a notification was queued.
    /// </summary>
    public async Task<bool> NotifyEventFirstShownAsync(EventNotice notice, DateTime day, int excludedUserID)
    {
        LogAndCheckEvent(nameof(NotifyEventFirstShownAsync), notice);
        return await SaveDailyEventAsync(CreateEventNotification(notice, NotificationTypes.Event, ShownTitle(notice), JobTime(day), excludedUserID));
    }

    /// <summary>
    /// Tells everyone except <paramref name="changedByUserID"/> that an event has a new date, time or location,
    /// e.g. "Þorrablót · 21. janúar kl. 19:00 · Bláskógar 3".
    /// </summary>
    public async Task NotifyEventChangedAsync(EventNotice notice, int changedByUserID)
    {
        LogAndCheckEvent(nameof(NotifyEventChangedAsync), notice);
        var title = WithLocation(ShownTitle(notice), notice);
        var saved = await notifications.SaveAsync(CreateEventNotification(notice, NotificationTypes.EventChanged, title, DateTime.UtcNow, changedByUserID));
        await queue.EnqueueAsync(saved.ID);
    }

    /// <summary>
    /// Reminds each recipient that an event is today, e.g. "Þorrablót er í dag kl. 19:00 · Bláskógar 3".
    /// Running it again for the same day sends nothing new. Returns how many notifications were queued.
    /// </summary>
    public async Task<int> NotifyEventTodayAsync(EventNotice notice, DateTime day, IEnumerable<int> recipientUserIDs)
    {
        LogAndCheckEvent(nameof(NotifyEventTodayAsync), notice);
        var title = WithLocation($"{CollapseWhitespace(notice.Name)} er í dag{TimeSuffix(notice.Date)}", notice);
        var queued = 0;
        foreach (var userID in recipientUserIDs.Where(id => id > 0).Distinct())
        {
            var notification = CreateEventNotification(notice, NotificationTypes.EventToday, title, JobTime(day), null);
            notification.RecipientUserID = userID;
            queued += await SaveDailyEventAsync(notification) ? 1 : 0;
        }
        return queued;
    }

    /// <summary>
    /// Tells each recipient that <paramref name="username"/> wrote about an event, titled "{username} um {event}: {text}".
    /// A recipient who has been told about the chat isn't told again until <see cref="MarkEventChatOpenedAsync"/>.
    /// A recipient that fails is logged and skipped. Returns how many notifications were queued.
    /// </summary>
    public async Task<int> NotifyEventMessageAsync(EventNotice notice, string username, string text, IEnumerable<int> recipientUserIDs)
    {
        LogAndCheckEvent(nameof(NotifyEventMessageAsync), notice);
        var title = $"{CollapseWhitespace(username)} um {CollapseWhitespace(notice.Name)}: {CollapseWhitespace(text)}";
        var created = DateTime.UtcNow;

        var results = await Task.WhenAll(recipientUserIDs.Where(id => id > 0).Distinct().Select(userID =>
        {
            var notification = CreateEventNotification(notice, NotificationTypes.EventChat, title, created, null);
            notification.RecipientUserID = userID;
            return TryNotifyUntilOpenedAsync(notification, userID, EventChatKey(notice.EventID));
        }));
        return results.Count(queued => queued);
    }

    /// <summary>Call when the member opens the event's chat, so that they are told about the next message in it.</summary>
    public async Task MarkEventChatOpenedAsync(int eventID, int userID)
    {
        log.LogInformation("[{Class}.{Method}] User {UserID} opened the chat about event {EventID}", nameof(NotificationInteractor), nameof(MarkEventChatOpenedAsync), userID, eventID);
        await seen.RemoveUnopenedAsync(userID, EventChatKey(eventID));
    }

    private static string EventChatKey(int eventID) => $"{NotificationTypes.EventChat}-{eventID}";

    private async Task<bool> TryNotifyUntilOpenedAsync(Notification notification, int userID, string key)
    {
        var added = false;
        try
        {
            added = await seen.TryAddUnopenedAsync(userID, key);
            if (!added)
            {
                return false;
            }
            var saved = await notifications.SaveAsync(notification);
            await queue.EnqueueAsync(saved.ID);
            return true;
        }
        catch (Exception ex)
        {
            log.LogWarning(ex, "[{Class}.{Method}] Notifying user {UserID} about '{Key}' failed", nameof(NotificationInteractor), nameof(TryNotifyUntilOpenedAsync), userID, key);
            if (added)
            {
                await ForgetUnopenedAsync(userID, key);
            }
            return false;
        }
    }

    // They weren't told, so the next message has to tell them.
    private async Task ForgetUnopenedAsync(int userID, string key)
    {
        try
        {
            await seen.RemoveUnopenedAsync(userID, key);
        }
        catch (Exception ex)
        {
            log.LogWarning(ex, "[{Class}.{Method}] User {UserID} won't be notified about '{Key}' until they open it", nameof(NotificationInteractor), nameof(ForgetUnopenedAsync), userID, key);
        }
    }

    private void LogAndCheckEvent(string method, EventNotice notice)
    {
        log.LogInformation("[{Class}.{Method}] Notifying about event {EventID}", nameof(NotificationInteractor), method, notice.EventID);
        if (notice.EventID <= 0)
        {
            throw new ArgumentException("Event ID must be positive", nameof(notice));
        }
    }

    private static Notification CreateEventNotification(EventNotice notice, string type, string title, DateTime created, int? excludedUserID) => new()
    {
        Type = type,
        Title = Truncate(title),
        Link = $"/events/{notice.EventID}",
        RecipientUserID = null,
        ExcludedUserID = excludedUserID > 0 ? excludedUserID : null,
        Created = created
    };

    // Saved under a fixed key and time, so the same notification can't be saved twice.
    private async Task<bool> SaveDailyEventAsync(Notification notification)
    {
        notification.Key = $"{notification.Type}-{notification.Link.Split('/')[^1]}";
        var saved = await notifications.SaveIfNewAsync(notification);
        if (saved == null)
        {
            return false;
        }
        await queue.EnqueueAsync(saved.ID);
        return true;
    }

    private static DateTime JobTime(DateTime day) => DateTime.SpecifyKind(day.Date, DateTimeKind.Utc) + EventJobTime;

    private static string ShownTitle(EventNotice notice) =>
        $"{CollapseWhitespace(notice.Name)} · {notice.Date.ToString("d. MMMM", CultureInfo.GetCultureInfo("is-IS"))}{TimeSuffix(notice.Date)}";

    private static string TimeSuffix(DateTime date) =>
        date is { Hour: 0, Minute: 0 } ? "" : $" kl. {date.ToString("HH:mm", CultureInfo.InvariantCulture)}";

    private static string WithLocation(string title, EventNotice notice) =>
        string.IsNullOrWhiteSpace(notice.Location) ? title : $"{title} · {CollapseWhitespace(notice.Location)}";

    private static string BeerLink(string beerID) => $"/beer/{Uri.EscapeDataString(beerID)}";

    private static string CollapseWhitespace(string? value) =>
        string.Join(' ', (value ?? "").Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));

    private static string Truncate(string title) =>
        title.Length > TitleMaxLength ? title[..(TitleMaxLength - 1)] + "…" : title;

    public async Task<NotificationList> GetNotificationsAsync(int userID, int top = 50)
    {
        log.LogInformation("[{Class}.{Method}] Getting notifications for user {UserID}", nameof(NotificationInteractor), nameof(GetNotificationsAsync), userID);
        var lastSeen = await seen.GetLastSeenAsync(userID);
        var items = await notifications.GetLatestAsync(userID, top);
        return new NotificationList { LastSeen = lastSeen, Notifications = items };
    }

    public async Task<bool> HasUnreadAsync(int userID)
    {
        log.LogInformation("[{Class}.{Method}] Checking unread for user {UserID}", nameof(NotificationInteractor), nameof(HasUnreadAsync), userID);
        var lastSeen = await seen.GetLastSeenAsync(userID);
        var latest = await notifications.GetLatestAsync(userID, 1);
        if (latest.Count == 0)
        {
            return false;
        }
        return lastSeen == null || latest[0].Created > lastSeen.Value;
    }

    /// <summary>
    /// Marks notifications as seen up to <paramref name="upTo"/>, the newest notification the member was shown.
    /// Without it, everything up to now is marked seen. Never moves the marker backwards or into the future.
    /// </summary>
    public async Task MarkSeenAsync(int userID, DateTime? upTo = null)
    {
        log.LogInformation("[{Class}.{Method}] Marking notifications seen for user {UserID}", nameof(NotificationInteractor), nameof(MarkSeenAsync), userID);
        var now = DateTime.UtcNow;
        var seenAt = upTo.HasValue && upTo.Value.ToUniversalTime() < now ? upTo.Value.ToUniversalTime() : now;

        var current = await seen.GetLastSeenAsync(userID);
        if (current.HasValue && current.Value >= seenAt)
        {
            return;
        }
        await seen.SetLastSeenAsync(userID, seenAt);
    }

    private const int MaxEndpointLength = 2048;

    // Hosts of the browser push services (Chrome/Edge-Chromium/Opera, Firefox, Windows, Safari).
    // A subdomain of one of these also matches, since WNS and Apple use per-region hosts.
    private static readonly string[] PushServiceHosts =
    [
        "fcm.googleapis.com",
        "android.googleapis.com",
        "push.services.mozilla.com",
        "notify.windows.com",
        "push.apple.com",
    ];

    private static bool IsKnownPushService(Uri endpoint)
    {
        var host = endpoint.IdnHost.ToLowerInvariant();
        return PushServiceHosts.Any(h => host == h || host.EndsWith("." + h, StringComparison.Ordinal));
    }

    public async Task SaveSubscriptionAsync(PushSubscription subscription)
    {
        log.LogInformation("[{Class}.{Method}] Saving push subscription for user {UserID}", nameof(NotificationInteractor), nameof(SaveSubscriptionAsync), subscription.UserID);
        if (string.IsNullOrWhiteSpace(subscription.Endpoint)
            || string.IsNullOrWhiteSpace(subscription.P256dh)
            || string.IsNullOrWhiteSpace(subscription.Auth))
        {
            throw new ArgumentException("Endpoint, P256dh and Auth are required", nameof(subscription));
        }

        if (subscription.Endpoint.Length > MaxEndpointLength
            || !Uri.TryCreate(subscription.Endpoint, UriKind.Absolute, out var endpointUri)
            || endpointUri.Scheme != Uri.UriSchemeHttps)
        {
            throw new ArgumentException("Endpoint must be an absolute https URL of at most 2048 characters", nameof(subscription));
        }

        if (!IsKnownPushService(endpointUri))
        {
            throw new ArgumentException("Endpoint must belong to a known browser push service", nameof(subscription));
        }

        subscription.Created = DateTime.UtcNow;
        await subscriptions.UpsertAsync(subscription);
    }

    public async Task RemoveSubscriptionAsync(int userID, string endpoint)
    {
        log.LogInformation("[{Class}.{Method}] Removing push subscription for user {UserID}", nameof(NotificationInteractor), nameof(RemoveSubscriptionAsync), userID);
        var stored = await subscriptions.GetAsync(endpoint);
        if (stored == null || stored.UserID != userID)
        {
            return;
        }
        await subscriptions.DeleteAsync(endpoint);
    }

    public async Task<bool> IsSubscribedAsync(int userID, string endpoint)
    {
        log.LogInformation("[{Class}.{Method}] Checking push subscription for user {UserID}", nameof(NotificationInteractor), nameof(IsSubscribedAsync), userID);
        var stored = await subscriptions.GetAsync(endpoint);
        return stored?.UserID == userID;
    }
}
