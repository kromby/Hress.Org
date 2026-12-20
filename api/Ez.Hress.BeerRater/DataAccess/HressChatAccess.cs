using Ez.Hress.BeerRater.Entities;
using Ez.Hress.BeerRater.UseCases;
using Ez.Hress.Chat.UseCases;
using Ez.Hress.Shared.UseCases;
using Microsoft.Extensions.Logging;
using HressChat = Ez.Hress.Chat.Entities;

namespace Ez.Hress.BeerRater.DataAccess;

// The only BeerRater class that uses the Hress chat and image modules. Extracting BeerRater
// means replacing this with calls to the Hress chat and image APIs.
public class HressChatAccess : IBeerChatDataAccess
{
    public const string CategorySetting = "Ez.Hress.BeerRater.ChatCategoryID";

    private readonly ChatInteractor _chatInteractor;
    private readonly ImageInteractor _imageInteractor;
    private readonly int _categoryID;
    private readonly ILogger<HressChatAccess> _logger;
    private readonly string _className;

    // categoryID is the "Beer Rater" chat category (adm_Component), from the CategorySetting app setting.
    public HressChatAccess(ChatInteractor chatInteractor, ImageInteractor imageInteractor, int categoryID, ILogger<HressChatAccess> logger)
    {
        _chatInteractor = chatInteractor;
        _imageInteractor = imageInteractor;
        _categoryID = categoryID;
        _logger = logger;
        _className = nameof(HressChatAccess);
    }

    public async Task<IList<ChatMessage>> GetMessagesAsync(int threadID)
    {
        _logger.LogInformation("[{Class}.{Method}] Get messages for thread {ThreadID}", _className, nameof(GetMessagesAsync), threadID);

        var messages = await _chatInteractor.GetMessagesAsync(threadID);
        return messages.Select(ToChatMessage).ToList();
    }

    public async Task<IDictionary<int, int>> GetMessageCountsAsync(IReadOnlyCollection<int> threadIDs)
    {
        _logger.LogInformation("[{Class}.{Method}] Count messages in {Count} threads", _className, nameof(GetMessageCountsAsync), threadIDs.Count);

        return await _chatInteractor.GetMessageCountsAsync(threadIDs);
    }

    public async Task<(int ThreadID, ChatMessage Message)?> GetLatestMessageAsync(IReadOnlyCollection<int> threadIDs)
    {
        _logger.LogInformation("[{Class}.{Method}] Get the latest message in {Count} threads", _className, nameof(GetLatestMessageAsync), threadIDs.Count);

        var message = await _chatInteractor.GetLatestMessageAsync(threadIDs);
        return message == null ? null : (message.ThreadID, ToChatMessage(message));
    }

    public async Task<IList<int>> GetPosterIDsAsync(DateTime since)
    {
        _logger.LogInformation("[{Class}.{Method}] Get posters since {Since}", _className, nameof(GetPosterIDsAsync), since);

        if (_categoryID <= 0)
            throw new InvalidOperationException($"App setting '{CategorySetting}' is not set.");

        return await _chatInteractor.GetPosterIDsAsync(_categoryID, since);
    }

    public async Task<int> CreateThreadAsync(string name, int userID)
    {
        _logger.LogInformation("[{Class}.{Method}] Create thread '{Name}'", _className, nameof(CreateThreadAsync), name);

        // A missing category is a configuration error, not a bad request or an unknown beer.
        if (_categoryID <= 0)
            throw new InvalidOperationException($"App setting '{CategorySetting}' is not set.");

        try
        {
            return await _chatInteractor.CreateThreadAsync(_categoryID, name, userID);
        }
        catch (KeyNotFoundException ex)
        {
            throw new InvalidOperationException($"App setting '{CategorySetting}' doesn't point to a chat category.", ex);
        }
    }

    public async Task DeleteThreadAsync(int threadID, int userID)
    {
        _logger.LogInformation("[{Class}.{Method}] Delete thread {ThreadID}", _className, nameof(DeleteThreadAsync), threadID);

        await _chatInteractor.DeleteThreadAsync(threadID, userID);
    }

    public async Task<ChatMessage> PostMessageAsync(int threadID, int userID, string text, int? imageID)
    {
        _logger.LogInformation("[{Class}.{Method}] Post message to thread {ThreadID}", _className, nameof(PostMessageAsync), threadID);

        var message = await _chatInteractor.PostMessageAsync(threadID, userID, text, imageID);
        return ToChatMessage(message);
    }

    public async Task<ChatMessage> EditMessageAsync(int threadID, int messageID, int userID, string text, int? imageID)
    {
        _logger.LogInformation("[{Class}.{Method}] Edit message {MessageID} in thread {ThreadID}", _className, nameof(EditMessageAsync), messageID, threadID);

        var message = await _chatInteractor.EditMessageAsync(threadID, messageID, userID, text, imageID);
        return ToChatMessage(message);
    }

    public async Task DeleteMessageAsync(int threadID, int messageID, int userID)
    {
        _logger.LogInformation("[{Class}.{Method}] Delete message {MessageID} in thread {ThreadID}", _className, nameof(DeleteMessageAsync), messageID, threadID);

        await _chatInteractor.DeleteMessageAsync(threadID, messageID, userID);
    }

    public async Task<bool> ImageExistsAsync(int imageID)
    {
        _logger.LogInformation("[{Class}.{Method}] Check image {ImageID}", _className, nameof(ImageExistsAsync), imageID);

        return await _imageInteractor.ImageExistsAsync(imageID);
    }

    private static ChatMessage ToChatMessage(HressChat.ChatMessage message) => new()
    {
        ID = message.ID,
        UserID = message.UserID,
        Username = message.Username,
        AuthorImageID = message.AuthorImageID,
        Text = message.Text,
        ImageID = message.ImageID,
        Created = message.Inserted,
        Edited = message.Updated,
    };
}
