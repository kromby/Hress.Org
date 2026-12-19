namespace Ez.Hress.BeerRater.Entities;

// The newest chat message in a season, with the beer it's about, for the season sidebar.
public class LatestChatMessage
{
    public LatestChatMessage(Beer beer, ChatMessage message)
    {
        Beer = beer;
        Message = message;
    }

    public Beer Beer { get; set; }

    public ChatMessage Message { get; set; }
}
