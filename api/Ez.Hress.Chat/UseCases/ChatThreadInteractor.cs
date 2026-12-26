using Ez.Hress.Chat.Entities;
using Microsoft.Extensions.Logging;

namespace Ez.Hress.Chat.UseCases;

// The chat pages: which chats a member can see, and reading and writing in them.
public class ChatThreadInteractor
{
    public const int MaxPageSize = 50;
    public const int MaxNameLength = 50;
    public const int MessagesPerPage = 50;

    private readonly IChatThreadDataAccess _dataAccess;
    private readonly ChatInteractor _chatInteractor;
    private readonly IReadOnlyList<IChatLinkProvider> _linkProviders;
    private readonly ILogger<ChatThreadInteractor> _log;

    public ChatThreadInteractor(IChatThreadDataAccess dataAccess, ChatInteractor chatInteractor, IEnumerable<IChatLinkProvider> linkProviders, ILogger<ChatThreadInteractor> log)
    {
        _dataAccess = dataAccess;
        _chatInteractor = chatInteractor;
        _linkProviders = linkProviders.Where(p => p.CategoryID > 0).ToList();
        _log = log;
    }

    // The chats the member can see, the most recently used first. Throws KeyNotFoundException for an unknown category.
    public async Task<ChatThreadPage> GetThreadsAsync(int userID, int? categoryID, int page, int pageSize)
    {
        _log.LogInformation("[{Class}.{Method}] User {UserID} gets page {Page} of category {CategoryID}", nameof(ChatThreadInteractor), nameof(GetThreadsAsync), userID, page, categoryID);

        ValidatePaging(page, pageSize);

        var categories = await _dataAccess.GetCategoriesAsync();
        if (categoryID != null && categories.All(c => c.ID != categoryID))
            throw new KeyNotFoundException($"Chat category {categoryID} not found.");

        var threads = await GetVisibleThreadsAsync(userID, categories);
        return await ToPageAsync(threads.Where(t => categoryID == null || t.CategoryID == categoryID), categories, page, pageSize);
    }

    // The chats the member can see with every word in the name or in one message, the most recently used first.
    // Throws ArgumentException if the query is too short or too long.
    public async Task<ChatThreadPage> SearchAsync(int userID, string? query, int page, int pageSize)
    {
        _log.LogInformation("[{Class}.{Method}] User {UserID} searches, page {Page}", nameof(ChatThreadInteractor), nameof(SearchAsync), userID, page);

        ValidatePaging(page, pageSize);
        var words = ChatSearch.GetWords(query);

        var categories = await _dataAccess.GetCategoriesAsync();
        var threads = await GetVisibleThreadsAsync(userID, categories);
        var messages = await _dataAccess.FindMessagesAsync(words.Select(ChatSearch.GetStoredForms).ToList());
        // Turning messages into text is the slow part: only those that can change the result.
        var found = threads.Where(t => ChatSearch.ContainsAll(t.Name, words)).Select(t => t.ID).ToHashSet();
        foreach (var chat in messages.ToLookup(m => m.ThreadID).Where(c => !found.Contains(c.Key) && threads.Any(t => t.ID == c.Key)))
        {
            if (chat.Any(m => ChatSearch.ContainsAll(ChatText.ToPlainText(m.Html), words)))
                found.Add(chat.Key);
        }

        return await ToPageAsync(threads.Where(t => found.Contains(t.ID)), categories, page, pageSize);
    }

    // All categories, the most recently used first and those without chats last.
    public async Task<IList<ChatCategoryView>> GetCategoriesAsync(int userID)
    {
        _log.LogInformation("[{Class}.{Method}] User {UserID} gets the categories", nameof(ChatThreadInteractor), nameof(GetCategoriesAsync), userID);

        var categories = await _dataAccess.GetCategoriesAsync();
        var threads = (await GetVisibleThreadsAsync(userID, categories)).ToLookup(t => t.CategoryID);

        return categories
            .Select(c => new ChatCategoryView(c.ID, c.Name, threads[c.ID].Count(), threads[c.ID].Max(t => (DateTime?)t.LastActivity), CanCreateIn(c)))
            .OrderByDescending(c => c.LastActivity)
            .ThenBy(c => c.Name, StringComparer.Ordinal)
            .ToList();
    }

    // Throws KeyNotFoundException if the chat doesn't exist or the member can't see it.
    public async Task<ChatThreadView> GetThreadAsync(int threadID, int userID)
    {
        _log.LogInformation("[{Class}.{Method}] User {UserID} gets chat {ThreadID}", nameof(ChatThreadInteractor), nameof(GetThreadAsync), userID, threadID);

        var thread = await GetVisibleThreadAsync(threadID, userID);
        return (await ToViewsAsync([thread], await _dataAccess.GetCategoriesAsync())).Single();
    }

    // Creates a chat that's open to all members.
    // Throws ArgumentException for an invalid name, or a category that chats can't be created in.
    public async Task<ChatThreadView> CreateThreadAsync(int userID, int categoryID, string? name)
    {
        _log.LogInformation("[{Class}.{Method}] User {UserID} creates a chat in category {CategoryID}", nameof(ChatThreadInteractor), nameof(CreateThreadAsync), userID, categoryID);

        var trimmed = name?.Trim() ?? string.Empty;
        if (trimmed.Length == 0)
            throw new ArgumentException("A name is required.", nameof(name));
        if (trimmed.Length > MaxNameLength)
            throw new ArgumentException($"The name can be at most {MaxNameLength} characters.", nameof(name));

        var category = (await _dataAccess.GetCategoriesAsync()).FirstOrDefault(c => c.ID == categoryID);
        if (category == null || !CanCreateIn(category))
            throw new ArgumentException($"Chats can't be created in category {categoryID}.", nameof(categoryID));

        var threadID = await _dataAccess.CreatePublicThreadAsync(categoryID, trimmed, userID, DateTime.UtcNow);
        return await GetThreadAsync(threadID, userID);
    }

    // The newest messages, or the newest ones before a message, for reading back in time.
    public async Task<ChatMessagePage> GetMessagesAsync(int threadID, int userID, int? beforeMessageID)
    {
        _log.LogInformation("[{Class}.{Method}] User {UserID} reads chat {ThreadID} before {BeforeMessageID}", nameof(ChatThreadInteractor), nameof(GetMessagesAsync), userID, threadID, beforeMessageID);

        await GetVisibleThreadAsync(threadID, userID);

        // One more than is shown tells whether there are older ones.
        var messages = await _dataAccess.GetMessagesBeforeAsync(threadID, beforeMessageID, MessagesPerPage + 1);
        var page = messages.Take(MessagesPerPage).Reverse().ToList();
        foreach (var message in page)
        {
            message.Text = ChatText.ToPlainText(message.Text);
        }

        return new ChatMessagePage(page.Select(ToView).ToList(), messages.Count > MessagesPerPage);
    }

    public async Task<ChatMessageView> PostMessageAsync(int threadID, int userID, string? text, int? imageID)
    {
        await CheckCanWriteAsync(threadID, userID);
        return ToView(await _chatInteractor.PostMessageAsync(threadID, userID, text, imageID));
    }

    // Changes the member's own message.
    public async Task<ChatMessageView> EditMessageAsync(int threadID, int messageID, int userID, string? text, int? imageID)
    {
        await CheckCanWriteAsync(threadID, userID);
        return ToView(await _chatInteractor.EditMessageAsync(threadID, messageID, userID, text, imageID));
    }

    // Deletes the member's own message.
    public async Task DeleteMessageAsync(int threadID, int messageID, int userID)
    {
        await CheckCanWriteAsync(threadID, userID);
        await _chatInteractor.DeleteMessageAsync(threadID, messageID, userID);
    }

    // The chats of beers and events are written in on their own pages, which send
    // notifications and close the chats of a season that has ended.
    private async Task CheckCanWriteAsync(int threadID, int userID)
    {
        var thread = await GetVisibleThreadAsync(threadID, userID);
        if (IsLinked(thread.CategoryID))
            throw new UnauthorizedAccessException("This chat can't be written in here.");
    }

    private static ChatMessageView ToView(ChatMessage message) =>
        new(message.ID, message.UserID, message.Username, message.AuthorImageID, message.Text, message.ImageID, message.Inserted, message.Updated);

    // The access rule, for every way to reach a chat.
    private bool CanSee(ChatThread thread, int userID) =>
        thread.IsPublic || IsLinked(thread.CategoryID) || thread.CreatedBy == userID || thread.MemberIDs.Contains(userID);

    private bool IsLinked(int categoryID) => _linkProviders.Any(p => p.CategoryID == categoryID);

    private bool CanCreateIn(ChatCategory category) => category.IsPublic && !IsLinked(category.ID);

    private async Task<IList<ChatThread>> GetVisibleThreadsAsync(int userID, IList<ChatCategory> categories)
    {
        var categoryIDs = categories.Select(c => c.ID).ToHashSet();
        return (await _dataAccess.GetThreadsAsync())
            .Where(t => categoryIDs.Contains(t.CategoryID) && CanSee(t, userID))
            // Two first messages at once can leave an empty chat for a beer or an event.
            .Where(t => t.MessageCount > 0 || !IsLinked(t.CategoryID))
            .ToList();
    }

    private async Task<ChatThread> GetVisibleThreadAsync(int threadID, int userID)
    {
        var thread = await _dataAccess.GetThreadAsync(threadID);
        // The same answer for both, so that it doesn't tell that a private chat exists.
        if (thread == null || !CanSee(thread, userID))
            throw new KeyNotFoundException($"Chat {threadID} not found.");

        return thread;
    }

    private static void ValidatePaging(int page, int pageSize)
    {
        ArgumentOutOfRangeException.ThrowIfLessThan(page, 1);
        ArgumentOutOfRangeException.ThrowIfLessThan(pageSize, 1);
        ArgumentOutOfRangeException.ThrowIfGreaterThan(pageSize, MaxPageSize);
    }

    private async Task<ChatThreadPage> ToPageAsync(IEnumerable<ChatThread> threads, IList<ChatCategory> categories, int page, int pageSize)
    {
        var sorted = threads.OrderByDescending(t => t.LastActivity).ThenByDescending(t => t.ID).ToList();
        var skip = (long)(page - 1) * pageSize;
        var items = skip >= sorted.Count ? [] : sorted.Skip((int)skip).Take(pageSize).ToList();

        return new ChatThreadPage(await ToViewsAsync(items, categories), sorted.Count, page, pageSize);
    }

    private async Task<IList<ChatThreadView>> ToViewsAsync(IList<ChatThread> threads, IList<ChatCategory> categories)
    {
        var names = categories.ToDictionary(c => c.ID, c => c.Name);
        var links = new Dictionary<int, string>();
        foreach (var provider in _linkProviders.Where(p => threads.Any(t => t.CategoryID == p.CategoryID)))
        {
            foreach (var (threadID, href) in await provider.GetLinksAsync())
                links[threadID] = href;
        }

        return threads
            .Select(t => new ChatThreadView(t.ID, t.Name, t.CategoryID, names.GetValueOrDefault(t.CategoryID, string.Empty), t.MessageCount,
                t.LastActivity, t.LastUser, links.GetValueOrDefault(t.ID, $"/chat/{t.ID}"), !IsLinked(t.CategoryID)))
            .ToList();
    }
}
