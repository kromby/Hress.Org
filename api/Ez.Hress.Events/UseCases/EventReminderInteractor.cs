using Ez.Hress.Events.Entities;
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

        var jobTime = day + NotificationInteractor.EventJobTime;
        var queued = 0;
        foreach (var entity in await _eventDataAccess.GetEventsToNotify(day))
        {
            // What was saved after the job's time was announced by the API then. This matters when the job runs late.
            if (IsToday(entity, day) && entity.Inserted < jobTime)
            {
                queued += await _notificationInteractor.NotifyEventTodayAsync(entity.ToNotice(), day) ? 1 : 0;
            }
            else if (IsFirstShown(entity, day) && (entity.ShownFromSaved ?? entity.Inserted) < jobTime)
            {
                queued += await _notificationInteractor.NotifyEventFirstShownAsync(entity.ToNotice(), day, entity.InsertedBy) ? 1 : 0;
            }
        }
        return queued;
    }

    private static bool IsToday(Event entity, DateTime day) => entity.Date.Date == day;

    private static bool IsFirstShown(Event entity, DateTime day) => entity.Date.Date > day && entity.ShownFrom?.Date == day;
}
