using Ez.Hress.Scripts.Entities;
using Ez.Hress.Scripts.UseCases;
using Ez.Hress.Shared.DataAccess;
using Ez.Hress.Shared.Entities;
using Microsoft.Extensions.Logging;
using System.Data.SqlClient;

namespace Ez.Hress.Scripts.DataAccess;

public class NewsCommentSqlDataAccess : INewsCommentDataAccess
{
    internal const string CommentTypeShortcode = "TXT_COMMENT";
    private const int NewsComponentTypeId = 9;

    private const string CommentSelect = @"SELECT	comment.Id, comment.ComponentId, comment.TextValue, comment.Inserted, comment.InsertedBy, comment.Updated, comment.UpdatedBy, author.Username, userPhoto.ImageId 'AuthorImageID'
                        FROM	scr_Text comment
                        JOIN	adm_Component news ON news.Id = comment.ComponentId AND news.TypeId = 9 AND news.Deleted IS NULL
                        JOIN	adm_User author ON author.Id = comment.InsertedBy
                        LEFT OUTER JOIN	upf_Image userPhoto ON author.Id = userPhoto.UserId AND userPhoto.TypeId = 14
                        WHERE	comment.ComponentId = @newsId
                            AND	comment.TypeId = @commentTypeId
                            AND	comment.Deleted IS NULL";

    private readonly string _connectionString;
    private readonly ILogger<NewsCommentSqlDataAccess> _log;
    private int? _commentTypeId;

    public NewsCommentSqlDataAccess(DbConnectionInfo dbConnection, ILogger<NewsCommentSqlDataAccess> log)
    {
        _connectionString = dbConnection.ConnectionString;
        _log = log;
    }

    public async Task<IList<NewsComment>> GetCommentsAsync(int newsId)
    {
        const string sql = CommentSelect + @"
                        ORDER BY comment.Inserted ASC, comment.Id ASC";

        _log.LogInformation("[{Class}.{Method}] Getting comments for news '{NewsId}'", nameof(NewsCommentSqlDataAccess), nameof(GetCommentsAsync), newsId);

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();
        var commentTypeId = await GetCommentTypeIdAsync(connection);

        using var command = new SqlCommand(sql, connection);
        command.Parameters.AddWithValue("@newsId", newsId);
        command.Parameters.AddWithValue("@commentTypeId", commentTypeId);

        var list = new List<NewsComment>();
        using var reader = await command.ExecuteReaderAsync();
        while (await reader.ReadAsync())
        {
            list.Add(ParseComment(reader));
        }

        return list;
    }

    public async Task<NewsComment?> GetCommentAsync(int newsId, int commentId)
    {
        const string sql = CommentSelect + @"
                            AND	comment.Id = @commentId";

        _log.LogInformation("[{Class}.{Method}] Getting comment '{CommentId}' on news '{NewsId}'", nameof(NewsCommentSqlDataAccess), nameof(GetCommentAsync), commentId, newsId);

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();
        var commentTypeId = await GetCommentTypeIdAsync(connection);

        using var command = new SqlCommand(sql, connection);
        command.Parameters.AddWithValue("@newsId", newsId);
        command.Parameters.AddWithValue("@commentId", commentId);
        command.Parameters.AddWithValue("@commentTypeId", commentTypeId);

        using var reader = await command.ExecuteReaderAsync();
        return await reader.ReadAsync() ? ParseComment(reader) : null;
    }

    public async Task<int> AddCommentAsync(int newsId, int userId, string content, DateTime created)
    {
        // scr_Text has an insert trigger, so OUTPUT requires INTO @inserted.
        const string sql = @"DECLARE @inserted TABLE (Id int);
                        INSERT INTO scr_Text (ComponentId, TypeId, TextValue, InsertedBy, Inserted)
                        OUTPUT INSERTED.Id INTO @inserted
                        SELECT	news.Id, @commentTypeId, @content, @userId, @created
                        FROM	adm_Component news
                        WHERE	news.Id = @newsId
                            AND	news.TypeId = @newsTypeId
                            AND	news.Deleted IS NULL;
                        SELECT Id FROM @inserted;";

        _log.LogInformation("[{Class}.{Method}] Adding comment to news '{NewsId}' by user '{UserId}'",
            nameof(NewsCommentSqlDataAccess), nameof(AddCommentAsync), newsId, userId);

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();
        var commentTypeId = await GetCommentTypeIdAsync(connection);

        using var command = new SqlCommand(sql, connection);
        command.Parameters.AddWithValue("@commentTypeId", commentTypeId);
        command.Parameters.AddWithValue("@content", content);
        command.Parameters.AddWithValue("@userId", userId);
        command.Parameters.AddWithValue("@created", created);
        command.Parameters.AddWithValue("@newsId", newsId);
        command.Parameters.AddWithValue("@newsTypeId", NewsComponentTypeId);

        var id = await command.ExecuteScalarAsync();
        if (id == null || id == DBNull.Value)
        {
            throw new KeyNotFoundException($"News '{newsId}' not found");
        }

        return Convert.ToInt32(id);
    }

    public async Task<bool> UpdateCommentAsync(int newsId, int commentId, int userId, string content, DateTime updated)
    {
        const string sql = @"UPDATE	scr_Text
                        SET	TextValue = @content, Updated = @updated, UpdatedBy = @userId
                        WHERE	Id = @commentId
                            AND	ComponentId = @newsId
                            AND	TypeId = @commentTypeId
                            AND	InsertedBy = @userId
                            AND	Deleted IS NULL";

        _log.LogInformation("[{Class}.{Method}] Updating comment '{CommentId}' on news '{NewsId}' by user '{UserId}'",
            nameof(NewsCommentSqlDataAccess), nameof(UpdateCommentAsync), commentId, newsId, userId);

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();
        var commentTypeId = await GetCommentTypeIdAsync(connection);

        using var command = new SqlCommand(sql, connection);
        command.Parameters.AddWithValue("@content", content);
        command.Parameters.AddWithValue("@updated", updated);
        command.Parameters.AddWithValue("@userId", userId);
        command.Parameters.AddWithValue("@commentId", commentId);
        command.Parameters.AddWithValue("@newsId", newsId);
        command.Parameters.AddWithValue("@commentTypeId", commentTypeId);

        return await command.ExecuteNonQueryAsync() == 1;
    }

    public async Task<bool> DeleteCommentAsync(int newsId, int commentId, int userId, DateTime deleted)
    {
        const string sql = @"UPDATE	scr_Text
                        SET	Deleted = @deleted, DeletedBy = @userId
                        WHERE	Id = @commentId
                            AND	ComponentId = @newsId
                            AND	TypeId = @commentTypeId
                            AND	InsertedBy = @userId
                            AND	Deleted IS NULL";

        _log.LogInformation("[{Class}.{Method}] Deleting comment '{CommentId}' on news '{NewsId}' by user '{UserId}'",
            nameof(NewsCommentSqlDataAccess), nameof(DeleteCommentAsync), commentId, newsId, userId);

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();
        var commentTypeId = await GetCommentTypeIdAsync(connection);

        using var command = new SqlCommand(sql, connection);
        command.Parameters.AddWithValue("@deleted", deleted);
        command.Parameters.AddWithValue("@userId", userId);
        command.Parameters.AddWithValue("@commentId", commentId);
        command.Parameters.AddWithValue("@newsId", newsId);
        command.Parameters.AddWithValue("@commentTypeId", commentTypeId);

        return await command.ExecuteNonQueryAsync() == 1;
    }

    public async Task<IList<int>> GetCommenterIdsAsync(int newsId)
    {
        const string sql = @"SELECT	DISTINCT comment.InsertedBy
                        FROM	scr_Text comment
                        WHERE	comment.ComponentId = @newsId
                            AND	comment.TypeId = @commentTypeId
                            AND	comment.Deleted IS NULL
                            AND	comment.InsertedBy IS NOT NULL";

        _log.LogInformation("[{Class}.{Method}] Getting commenter IDs for news '{NewsId}'",
            nameof(NewsCommentSqlDataAccess), nameof(GetCommenterIdsAsync), newsId);

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();
        var commentTypeId = await GetCommentTypeIdAsync(connection);

        using var command = new SqlCommand(sql, connection);
        command.Parameters.AddWithValue("@newsId", newsId);
        command.Parameters.AddWithValue("@commentTypeId", commentTypeId);

        var list = new List<int>();
        using var reader = await command.ExecuteReaderAsync();
        while (await reader.ReadAsync())
        {
            list.Add(Convert.ToInt32(reader[0]));
        }

        return list;
    }

    private async Task<int> GetCommentTypeIdAsync(SqlConnection connection)
    {
        if (_commentTypeId.HasValue)
        {
            return _commentTypeId.Value;
        }

        const string sql = "SELECT Id FROM gen_Type WHERE Shortcode = @Shortcode";

        using var command = new SqlCommand(sql, connection);
        command.Parameters.AddWithValue("@Shortcode", CommentTypeShortcode);

        var ids = new List<int>();
        using (var reader = await command.ExecuteReaderAsync())
        {
            while (await reader.ReadAsync())
            {
                ids.Add(reader.GetInt32(0));
            }
        }

        if (ids.Count != 1)
        {
            throw new InvalidOperationException($"Expected exactly one gen_Type with shortcode '{CommentTypeShortcode}' but found {ids.Count}");
        }

        _commentTypeId = ids[0];
        return ids[0];
    }

    internal static NewsComment ParseComment(SqlDataReader reader)
    {
        var insertedBy = reader.GetInt32(reader.GetOrdinal("InsertedBy"));
        var entity = new NewsComment
        {
            ID = reader.GetInt32(reader.GetOrdinal("Id")),
            NewsId = reader.GetInt32(reader.GetOrdinal("ComponentId")),
            Content = reader.GetString(reader.GetOrdinal("TextValue")),
            // Stored as Icelandic local time, which is UTC all year.
            Inserted = DateTime.SpecifyKind(reader.GetDateTime(reader.GetOrdinal("Inserted")), DateTimeKind.Utc),
            InsertedBy = insertedBy,
            Updated = reader.IsDBNull(reader.GetOrdinal("Updated"))
                ? null
                : DateTime.SpecifyKind(reader.GetDateTime(reader.GetOrdinal("Updated")), DateTimeKind.Utc),
            UpdatedBy = SqlHelper.GetNullableInt(reader, "UpdatedBy"),
            Author = new UserBasicEntity
            {
                ID = insertedBy,
                Username = reader.GetString(reader.GetOrdinal("Username")),
            }
        };

        if (!reader.IsDBNull(reader.GetOrdinal("AuthorImageID")))
        {
            entity.Author.ProfilePhotoId = reader.GetInt32(reader.GetOrdinal("AuthorImageID"));
        }

        return entity;
    }
}
