using Ez.Hress.Notifications.UseCases;
using Ez.Hress.Scripts.Entities;
using Microsoft.Extensions.Logging;

namespace Ez.Hress.Scripts.UseCases;

public class NewsCommentInteractor
{
    public const int MaxContentLength = 2000;

    private readonly INewsDataAccess _newsDataAccess;
    private readonly INewsCommentDataAccess _commentDataAccess;
    private readonly NotificationInteractor _notificationInteractor;
    private readonly ILogger<NewsCommentInteractor> _log;
    private readonly TimeSpan _notifyTimeout;

    public NewsCommentInteractor(
        INewsDataAccess newsDataAccess,
        INewsCommentDataAccess commentDataAccess,
        NotificationInteractor notificationInteractor,
        ILogger<NewsCommentInteractor> log,
        TimeSpan? notifyTimeout = null)
    {
        _newsDataAccess = newsDataAccess;
        _commentDataAccess = commentDataAccess;
        _notificationInteractor = notificationInteractor;
        _log = log;
        _notifyTimeout = notifyTimeout ?? TimeSpan.FromSeconds(5);
    }

    public async Task<IList<NewsComment>> GetCommentsAsync(int newsId)
    {
        _log.LogInformation("[{Class}.{Method}] Getting comments for news '{NewsId}'", nameof(NewsCommentInteractor), nameof(GetCommentsAsync), newsId);

        await RequireNewsAsync(newsId);
        return await _commentDataAccess.GetCommentsAsync(newsId);
    }

    public async Task<NewsComment> AddCommentAsync(int newsId, int userId, string? content)
    {
        ValidateUserId(userId);
        var trimmed = ValidateContent(content);

        var news = await RequireNewsAsync(newsId);
        var now = DateTime.UtcNow;

        _log.LogInformation("[{Class}.{Method}] Adding comment to news '{NewsId}' by user '{UserId}'",
            nameof(NewsCommentInteractor), nameof(AddCommentAsync), newsId, userId);

        var commentId = await _commentDataAccess.AddCommentAsync(newsId, userId, trimmed, now);
        var created = await _commentDataAccess.GetCommentAsync(newsId, commentId)
            ?? new NewsComment
            {
                ID = commentId,
                NewsId = newsId,
                Content = trimmed,
                Inserted = now,
                InsertedBy = userId,
            };

        await TryNotifyCommentAsync(news, created, userId);
        return created;
    }

    public async Task<NewsComment> UpdateCommentAsync(int newsId, int commentId, int userId, string? content)
    {
        ValidateUserId(userId);
        var trimmed = ValidateContent(content);

        var existing = await RequireOwnedCommentAsync(newsId, commentId, userId, nameof(UpdateCommentAsync), "Only the author can edit this comment");
        var now = DateTime.UtcNow;

        _log.LogInformation("[{Class}.{Method}] Updating comment '{CommentId}' on news '{NewsId}' by user '{UserId}'",
            nameof(NewsCommentInteractor), nameof(UpdateCommentAsync), commentId, newsId, userId);

        var updated = await _commentDataAccess.UpdateCommentAsync(newsId, commentId, userId, trimmed, now);
        if (!updated)
        {
            throw new KeyNotFoundException($"Comment '{commentId}' on news '{newsId}' not found");
        }

        existing.Content = trimmed;
        existing.Updated = now;
        existing.UpdatedBy = userId;
        return existing;
    }

    public async Task DeleteCommentAsync(int newsId, int commentId, int userId)
    {
        ValidateUserId(userId);

        await RequireOwnedCommentAsync(newsId, commentId, userId, nameof(DeleteCommentAsync), "Only the author can delete this comment");

        _log.LogInformation("[{Class}.{Method}] Deleting comment '{CommentId}' on news '{NewsId}' by user '{UserId}'",
            nameof(NewsCommentInteractor), nameof(DeleteCommentAsync), commentId, newsId, userId);

        var deleted = await _commentDataAccess.DeleteCommentAsync(newsId, commentId, userId, DateTime.UtcNow);
        if (!deleted)
        {
            throw new KeyNotFoundException($"Comment '{commentId}' on news '{newsId}' not found");
        }
    }

    private async Task<News> RequireNewsAsync(int newsId)
    {
        if (newsId < 1)
        {
            throw new KeyNotFoundException($"News '{newsId}' not found");
        }

        var news = await _newsDataAccess.GetNews(newsId);
        if (news == null || news.ID < 1)
        {
            throw new KeyNotFoundException($"News '{newsId}' not found");
        }

        return news;
    }

    private async Task<NewsComment> RequireOwnedCommentAsync(int newsId, int commentId, int userId, string methodName, string forbiddenMessage)
    {
        if (newsId < 1 || commentId < 1)
        {
            throw new KeyNotFoundException($"Comment '{commentId}' on news '{newsId}' not found");
        }

        var existing = await _commentDataAccess.GetCommentAsync(newsId, commentId);
        if (existing == null || existing.ID < 1)
        {
            throw new KeyNotFoundException($"Comment '{commentId}' on news '{newsId}' not found");
        }

        if (existing.InsertedBy != userId)
        {
            _log.LogWarning("[{Class}.{Method}] User '{UserId}' is not the author of comment '{CommentId}' on news '{NewsId}'",
                nameof(NewsCommentInteractor), methodName, userId, commentId, newsId);
            throw new UnauthorizedAccessException(forbiddenMessage);
        }

        return existing;
    }

    private async Task TryNotifyCommentAsync(News news, NewsComment comment, int commenterId)
    {
        try
        {
            await NotifyCommentAsync(news, comment, commenterId).WaitAsync(_notifyTimeout);
        }
        catch (Exception ex)
        {
            _log.LogError(ex, "[{Class}.{Method}] Failed to notify about comment '{CommentId}' on news '{NewsId}'",
                nameof(NewsCommentInteractor), nameof(TryNotifyCommentAsync), comment.ID, news.ID);
        }
    }

    private async Task NotifyCommentAsync(News news, NewsComment comment, int commenterId)
    {
        var commenterIds = await _commentDataAccess.GetCommenterIdsAsync(news.ID);
        var recipients = commenterIds
            .Append(news.InsertedBy)
            .Where(id => id > 0 && id != commenterId)
            .Distinct()
            .ToList();

        if (recipients.Count == 0)
        {
            return;
        }

        var commenterName = comment.Author?.Username ?? comment.Author?.Name ?? string.Empty;
        await _notificationInteractor.NotifyNewsCommentAsync(
            news.ID,
            news.Name ?? string.Empty,
            comment.ID,
            commenterName,
            recipients,
            comment.Inserted);
    }

    private static void ValidateUserId(int userId)
    {
        if (userId < 1)
        {
            throw new ArgumentException("User ID must be a positive number", nameof(userId));
        }
    }

    private static string ValidateContent(string? content)
    {
        var trimmed = (content ?? string.Empty).Trim();
        if (string.IsNullOrWhiteSpace(trimmed))
        {
            throw new ArgumentException("Comment content is required", nameof(content));
        }

        if (trimmed.Length > MaxContentLength)
        {
            throw new ArgumentException($"Comment content must be at most {MaxContentLength} characters", nameof(content));
        }

        return trimmed;
    }
}
