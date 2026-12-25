using Ez.Hress.Events.UseCases;
using Ez.Hress.Shared.Entities;
using Microsoft.Azure.Functions.Worker;
using Microsoft.Extensions.Logging;

namespace Ez.Hress.NotificationFunctions;

public class EventReminderFunction(EventReminderInteractor reminderInteractor, DbConnectionInfo dbConnectionInfo, ILogger<EventReminderFunction> log)
{
    // 09:00 every day. Linux Function Apps run timers in UTC, which is also Iceland's time all year.
    // Keep in sync with NotificationInteractor.EventJobTime.
    public const string Schedule = "0 0 9 * * *";

    [Function("eventReminder")]
    public async Task RunAsync([TimerTrigger(Schedule)] TimerInfo timer)
    {
        if (string.IsNullOrWhiteSpace(dbConnectionInfo.ConnectionString))
        {
            log.LogWarning("[EventReminderFunction.RunAsync] Skipped: setting 'Ez.Hress.Database.ConnectionString' is missing (see README.md)");
            return;
        }

        // Failures propagate so the run shows as failed. Running it again the same day is safe:
        // nobody gets a second notification about the same event.
        var queued = await reminderInteractor.NotifyAsync(DateTime.UtcNow);

        log.LogInformation("[EventReminderFunction.RunAsync] Queued {Queued} event notifications", queued);
    }
}
