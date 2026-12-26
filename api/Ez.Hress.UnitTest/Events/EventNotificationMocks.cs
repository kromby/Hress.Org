using Ez.Hress.Notifications.UseCases;
using Microsoft.Extensions.Logging;
using Moq;

namespace Ez.Hress.UnitTest.Events;

internal static class EventNotificationMocks
{
    /// <summary>A real interactor on top of the given storage and queue, or of ones that do nothing.</summary>
    public static NotificationInteractor CreateInteractor(INotificationDataAccess? notifications = null, IPushQueue? queue = null, INotificationSeenDataAccess? seen = null) =>
        new(notifications ?? Mock.Of<INotificationDataAccess>(), seen ?? Mock.Of<INotificationSeenDataAccess>(), Mock.Of<IPushSubscriptionDataAccess>(),
            queue ?? Mock.Of<IPushQueue>(), Mock.Of<ILogger<NotificationInteractor>>());
}
