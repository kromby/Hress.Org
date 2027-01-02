using Ez.Hress.Scripts.Entities;

namespace Ez.Hress.Scripts.UseCases;

public interface INewsCommentDataAccess
{
    Task<IList<NewsComment>> GetCommentsAsync(int newsId);

    Task<NewsComment?> GetCommentAsync(int newsId, int commentId);

    Task<int> AddCommentAsync(int newsId, int userId, string content, DateTime created);

    Task<bool> UpdateCommentAsync(int newsId, int commentId, int userId, string content, DateTime updated);

    Task<bool> DeleteCommentAsync(int newsId, int commentId, int userId, DateTime deleted);

    Task<IList<int>> GetCommenterIdsAsync(int newsId);
}
