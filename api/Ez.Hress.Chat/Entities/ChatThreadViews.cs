namespace Ez.Hress.Chat.Entities;

// A chat as a member sees it. Href is the page it's read on.
public record ChatThreadView(int ID, string Name, int CategoryID, string CategoryName, int MessageCount,
    DateTime LastActivity, ChatUser? LastUser, string Href, bool CanPost);

public record ChatThreadPage(IList<ChatThreadView> Items, int Total, int Page, int PageSize);

// ChatCount and LastActivity only cover the chats the member can see.
public record ChatCategoryView(int ID, string Name, int ChatCount, DateTime? LastActivity, bool CanCreate);

public record ChatMessageView(int ID, int UserID, string Username, int? AuthorImageID, string Text, int? ImageID, DateTime Created, DateTime? Edited);

// Messages oldest first. HasOlder tells whether there are more before them.
public record ChatMessagePage(IList<ChatMessageView> Messages, bool HasOlder);
