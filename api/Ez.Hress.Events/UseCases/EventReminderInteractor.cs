using Ez.Hress.Events.Entities;
using Ez.Hress.Notifications.UseCases;
using Microsoft.Extensions.Logging;

namespace Ez.Hress.Events.UseCases;

/// <summary>The daily notifications about events: reminders of today's to those who are expected, and news of those first shown today.</summary>
public class EventReminderInteractor
{
    /// <summary>Who counts as a regular at Hardhead: the hosts and guests of nights in this many months before today.</summary>
    public const int RegularMonths = 6;

    private readonly IEventDataAccess _eventDataAccess;
    private readonly IEventConnectionDataAccess _connectionDataAccess;
    private readonly IEventRsvpDataAccess _rsvpDataAccess;
    private readonly NotificationInteractor _notificationInteractor;
    private readonly ILogger<EventReminderInteractor> _log;

    public EventReminderInteractor(IEventDataAccess eventDataAccess, IEventRsvpDataAccess rsvpDataAccess, IEventConnectionDataAccess connectionDataAccess,
        NotificationInteractor notificationInteractor, ILogger<EventReminderInteractor> log)
    {
        _eventDataAccess = eventDataAccess;
        _rsvpDataAccess = rsvpDataAccess;
        _connectionDataAccess = connectionDataAccess;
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
                queued += await _notificationInteractor.NotifyEventTodayAsync(entity.ToNotice(), day, await GetExpectedUserIdsAsync(entity, day));
            }
            else if (IsFirstShown(entity, day) && (entity.ShownFromSaved ?? entity.Inserted) < jobTime)
            {
                queued += await _notificationInteractor.NotifyEventFirstShownAsync(entity.ToNotice(), day, entity.InsertedBy) ? 1 : 0;
            }
        }
        return queued;
    }

    // Those who are or may be coming. The regulars at Hardhead are also expected at its nights, unless they have said no.
    private async Task<IEnumerable<int>> GetExpectedUserIdsAsync(Event entity, DateTime day)
    {
        var rsvps = await _rsvpDataAccess.GetRsvps(entity.ID);
        var coming = rsvps.Where(r => r.Answer is RsvpAnswers.Yes or RsvpAnswers.Maybe).Select(r => r.User.ID);
        if (entity.ConnectedTo?.Type != ConnectionTypes.Hardhead)
            return coming;

        // Until today, because being a guest tonight doesn't make someone a regular.
        var regulars = await _connectionDataAccess.GetHardheadAttendeeIds(day.AddMonths(-RegularMonths), day);
        return coming.Union(regulars.Except(rsvps.Where(r => r.Answer == RsvpAnswers.No).Select(r => r.User.ID)));
    }

    private static bool IsToday(Event entity, DateTime day) => entity.Date.Date == day;

    private static bool IsFirstShown(Event entity, DateTime day) => entity.Date.Date > day && entity.ShownFrom?.Date == day;
}
