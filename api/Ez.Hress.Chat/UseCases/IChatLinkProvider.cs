namespace Ez.Hress.Chat.UseCases;

// A category whose chats belong to something else, e.g. a beer or an event. They're open to
// every member, and are written in on the page of what they belong to.
public interface IChatLinkProvider
{
    // 0 when the category hasn't been set up.
    int CategoryID { get; }

    // The addresses of the pages the chats are on, by thread ID, e.g. "/events/7".
    // Chats without a page are left out.
    Task<IDictionary<int, string>> GetLinksAsync();
}
