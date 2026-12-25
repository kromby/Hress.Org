using Ez.Hress.Notifications.UseCases;
using Microsoft.Extensions.Logging;

namespace Ez.Hress.Events.UseCases;

/// <summary>The daily notifications about events: reminders of today's, and news of those first shown today.</summary>
public class EventReminderInteractor
{
    private readonly IEventDataAccess _eventDataAccess;
    private readonly NotificationInteractor _notificationInteractor;
    private readonly ILogger<EventReminderInteractor> _log;

    public EventReminderInteractor(IEventDataAccess eventDataAccess, NotificationInteractor notificationInteractor, ILogger<EventReminderInteractor> log)
    {
        _eventDataAccess = eventDataAccess;
        _notificationInteractor = notificationInteractor;
        _log = log;
    }

    /// <summary>Safe to run more than once a day: nobody is notified twice about the same thing.</summary>
    /// <returns>How many notifications were queued.</returns>
    public async Task<int> NotifyAsync(DateTime now)
    {
        var day = now.Date;
        _log.LogInformation("[{Class}.{Method}] Looking for events to notify about on {Day}", nameof(EventReminderInteractor), nameof(NotifyAsync), day);

        var queued = 0;
        foreach (var entity in await _eventDataAccess.GetEventsToNotify(day))
        {
            if (entity.Date.Date == day)
            {
                queued += await _notificationInteractor.NotifyEventTodayAsync(entity.ToNotice(), day) ? 1 : 0;
            }
            // Events created after the job's time were announced when they were saved, which matters if the job runs late.
            else if (entity.Inserted < day + NotificationInteractor.EventJobTime)
            {
                queued += await _notificationInteractor.NotifyEventFirstShownAsync(entity.ToNotice(), day, entity.InsertedBy) ? 1 : 0;
            }
        }
        return queued;
    }
}
