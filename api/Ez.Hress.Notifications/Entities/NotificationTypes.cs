namespace Ez.Hress.Notifications.Entities;

public static class NotificationTypes
{
    public const string News = "news";
    public const string NewsComment = "newsComment";
    /// <summary>The Hardhead reminder, which is no longer sent. Members still have old ones in their lists.</summary>
    public const string Hardhead = "hardhead";
    public const string Beer = "beer";
    public const string BeerChat = "beer-chat";
    public const string BeerRated = "beer-rated";
    public const string Event = "event";
    public const string EventChanged = "event-changed";
    public const string EventToday = "event-today";
    public const string EventChat = "event-chat";
}
