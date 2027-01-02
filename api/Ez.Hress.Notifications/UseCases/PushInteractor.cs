using Ez.Hress.Notifications.Entities;
using Microsoft.Extensions.Logging;

namespace Ez.Hress.Notifications.UseCases;

public class PushInteractor(
    INotificationDataAccess notifications,
    IPushSubscriptionDataAccess subscriptions,
    IPushSender sender,
    ILogger<PushInteractor> log)
{
    public const string NewsPushTitle = "Ný frétt";
    public const string NewsCommentPushTitle = "Ný athugasemd";
    public const string BeerPushTitle = "Nýr bjór í Ölrýni";
    public const string BeerChatPushTitle = "Ölrýnir";
    public const string EventPushTitle = "Viðburður á næstunni";
    public const string EventChangedPushTitle = "Breyttur viðburður";
    public const string EventTodayPushTitle = "Viðburður í dag";
    public const string EventChatPushTitle = "Spjall um viðburð";

    /// <summary>
    /// Sends the notification to the relevant devices. Per-device failures are counted, not thrown;
    /// storage failures propagate so the queue retries.
    /// </summary>
    public async Task<PushRunResult> SendAsync(string notificationID)
    {
        var notification = await notifications.GetAsync(notificationID);
        if (notification == null)
        {
            log.LogWarning("[{Class}.{Method}] Notification {NotificationID} not found", nameof(PushInteractor), nameof(SendAsync), notificationID);
            return new PushRunResult(0, 0, 0);
        }

        var all = await subscriptions.GetAllAsync();
        var targets = notification.RecipientUserID.HasValue
            ? all.Where(s => s.UserID == notification.RecipientUserID.Value).ToList()
            : all.Where(s => s.UserID != notification.ExcludedUserID).ToList();

        var pushTitle = notification.Type switch
        {
            NotificationTypes.NewsComment => NewsCommentPushTitle,
            NotificationTypes.Beer => BeerPushTitle,
            NotificationTypes.BeerChat => BeerChatPushTitle,
            NotificationTypes.BeerRated => BeerChatPushTitle,
            NotificationTypes.Event => EventPushTitle,
            NotificationTypes.EventChanged => EventChangedPushTitle,
            NotificationTypes.EventToday => EventTodayPushTitle,
            NotificationTypes.EventChat => EventChatPushTitle,
            _ => NewsPushTitle
        };
        var payload = new PushPayload(pushTitle, notification.Title, notification.Link);
        int sent = 0, removed = 0, failed = 0;

        foreach (var subscription in targets)
        {
            var result = await TrySendAsync(subscription, payload);

            switch (result)
            {
                case PushSendResult.Sent:
                    sent++;
                    break;
                case PushSendResult.Gone:
                    try
                    {
                        await subscriptions.DeleteAsync(subscription.Endpoint);
                        removed++;
                    }
                    catch (Exception ex)
                    {
                        log.LogWarning(ex, "[{Class}.{Method}] Removing a gone subscription failed", nameof(PushInteractor), nameof(SendAsync));
                        failed++;
                    }
                    break;
                default:
                    failed++;
                    break;
            }
        }

        log.LogInformation("[{Class}.{Method}] Notification {NotificationID}: sent {Sent}, removed {Removed}, failed {Failed}",
            nameof(PushInteractor), nameof(SendAsync), notificationID, sent, removed, failed);
        return new PushRunResult(sent, removed, failed);
    }

    // One device failing must never stop the others, so any exception counts as a failed send.
    private async Task<PushSendResult> TrySendAsync(PushSubscription subscription, PushPayload payload)
    {
        try
        {
            return await sender.SendAsync(subscription, payload);
        }
        catch (Exception ex)
        {
            log.LogWarning(ex, "[{Class}.{Method}] Sending to a device failed", nameof(PushInteractor), nameof(SendAsync));
            return PushSendResult.Failed;
        }
    }
}
