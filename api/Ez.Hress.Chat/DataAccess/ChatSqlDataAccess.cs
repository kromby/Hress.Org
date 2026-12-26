using Ez.Hress.Chat.Entities;
using Ez.Hress.Chat.UseCases;
using Ez.Hress.Shared.Entities;
using Microsoft.Extensions.Logging;
using System.Data;
using System.Data.SqlClient;

namespace Ez.Hress.Chat.DataAccess;

// Chat threads are adm_Component rows (TypeId 10) whose ParentId is their category,
// and messages are scr_Text rows (TypeId 36, TXT_BODY) on the thread, as in the legacy chat.
public class ChatSqlDataAccess : IChatDataAccess
{
    internal const int ChatTypeID = 10;
    internal const int BodyTextTypeID = 36;

    // The message columns, tables and filters, without the SELECT keyword, so a query can add TOP.
    internal const string MessageQuery = @"msg.Id, msg.ComponentId, msg.InsertedBy, msg.Inserted, msg.Updated, msg.TextValue, msg.ImageId, author.Username, userPhoto.ImageId 'AuthorImageID'
                        FROM	scr_Text msg
                        JOIN	adm_Component thread ON thread.Id = msg.ComponentId AND thread.TypeId = @chatTypeId AND thread.Deleted IS NULL
                        JOIN	adm_User author ON author.Id = msg.InsertedBy
                        LEFT OUTER JOIN	upf_Image userPhoto ON author.Id = userPhoto.UserId AND userPhoto.TypeId = 14
                        WHERE	msg.TypeId = @bodyTypeId
                            AND	msg.Deleted IS NULL";

    private const string SelectMessages = "SELECT\t" + MessageQuery;
    private const string SelectLatestMessage = "SELECT\tTOP 1 " + MessageQuery;

    private readonly string _connectionString;
    private readonly ILogger<ChatSqlDataAccess> _log;
    private readonly string _className;

    public ChatSqlDataAccess(DbConnectionInfo dbConnection, ILogger<ChatSqlDataAccess> log)
    {
        _connectionString = dbConnection.ConnectionString;
        _log = log;
        _className = nameof(ChatSqlDataAccess);
    }

    public async Task<IList<ChatMessage>> GetMessagesAsync(int threadID)
    {
        const string sql = SelectMessages + @"
                            AND	msg.ComponentId = @threadId
                        ORDER BY msg.Inserted, msg.Id";

        _log.LogInformation("[{Class}.{Method}] Get messages for thread {ThreadID}", _className, nameof(GetMessagesAsync), threadID);

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();

        using var command = CreateMessageCommand(sql, connection);
        command.Parameters.AddWithValue("threadId", threadID);

        var list = new List<ChatMessage>();
        using var reader = await command.ExecuteReaderAsync();
        while (await reader.ReadAsync())
        {
            list.Add(ParseMessage(reader));
        }

        return list;
    }

    public async Task<IDictionary<int, int>> GetMessageCountsAsync(IReadOnlyCollection<int> threadIDs)
    {
        _log.LogInformation("[{Class}.{Method}] Count messages in {Count} threads", _className, nameof(GetMessageCountsAsync), threadIDs.Count);

        var counts = new Dictionary<int, int>();
        if (threadIDs.Count == 0)
            return counts;

        // One parameter per thread: @thread0, @thread1, ...
        var ids = threadIDs.Distinct().ToList();
        var parameterNames = ids.Select((_, index) => $"@thread{index}");
        var sql = $@"SELECT	msg.ComponentId, COUNT(*) 'MessageCount'
                        FROM	scr_Text msg
                        JOIN	adm_Component thread ON thread.Id = msg.ComponentId AND thread.TypeId = @chatTypeId AND thread.Deleted IS NULL
                        WHERE	msg.TypeId = @bodyTypeId
                            AND	msg.Deleted IS NULL
                            AND	msg.ComponentId IN ({string.Join(", ", parameterNames)})
                        GROUP BY msg.ComponentId";

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();

        using var command = CreateMessageCommand(sql, connection);
        for (var index = 0; index < ids.Count; index++)
        {
            command.Parameters.AddWithValue($"thread{index}", ids[index]);
        }

        using var reader = await command.ExecuteReaderAsync();
        while (await reader.ReadAsync())
        {
            counts[reader.GetInt32(0)] = reader.GetInt32(1);
        }

        return counts;
    }

    public async Task<ChatMessage?> GetLatestMessageAsync(IReadOnlyCollection<int> threadIDs)
    {
        _log.LogInformation("[{Class}.{Method}] Get the latest message in {Count} threads", _className, nameof(GetLatestMessageAsync), threadIDs.Count);

        if (threadIDs.Count == 0)
            return null;

        // One parameter per thread: @thread0, @thread1, ...
        var ids = threadIDs.Distinct().ToList();
        var parameterNames = ids.Select((_, index) => $"@thread{index}");
        var sql = SelectLatestMessage + $@"
                            AND	msg.ComponentId IN ({string.Join(", ", parameterNames)})
                        ORDER BY msg.Inserted DESC, msg.Id DESC";

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();

        using var command = CreateMessageCommand(sql, connection);
        for (var index = 0; index < ids.Count; index++)
        {
            command.Parameters.AddWithValue($"thread{index}", ids[index]);
        }

        using var reader = await command.ExecuteReaderAsync();
        return await reader.ReadAsync() ? ParseMessage(reader) : null;
    }

    public async Task<IList<int>> GetPosterIDsAsync(int categoryID, DateTime since)
    {
        const string sql = @"SELECT	DISTINCT msg.InsertedBy
                        FROM	scr_Text msg
                        JOIN	adm_Component thread ON thread.Id = msg.ComponentId AND thread.TypeId = @chatTypeId AND thread.Deleted IS NULL
                        WHERE	msg.TypeId = @bodyTypeId
                            AND	msg.Deleted IS NULL
                            AND	thread.ParentId = @categoryId
                            AND	msg.InsertedBy IS NOT NULL
                            AND	msg.Inserted >= @since";

        _log.LogInformation("[{Class}.{Method}] Get posters in category {CategoryID}", _className, nameof(GetPosterIDsAsync), categoryID);

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();

        using var command = CreateMessageCommand(sql, connection);
        command.Parameters.AddWithValue("categoryId", categoryID);
        // Inserted is stored as Icelandic local time, which is UTC all year.
        command.Parameters.AddWithValue("since", since.Kind == DateTimeKind.Local ? since.ToUniversalTime() : since);

        var list = new List<int>();
        using var reader = await command.ExecuteReaderAsync();
        while (await reader.ReadAsync())
        {
            list.Add(Convert.ToInt32(reader[0]));
        }

        return list;
    }

    public async Task<ChatMessage?> GetMessageAsync(int messageID)
    {
        const string sql = SelectMessages + @"
                            AND	msg.Id = @messageId";

        _log.LogInformation("[{Class}.{Method}] Get message {MessageID}", _className, nameof(GetMessageAsync), messageID);

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();

        using var command = CreateMessageCommand(sql, connection);
        command.Parameters.AddWithValue("messageId", messageID);

        using var reader = await command.ExecuteReaderAsync();
        return await reader.ReadAsync() ? ParseMessage(reader) : null;
    }

    public async Task<int> CreateThreadAsync(int categoryID, string name, int userID, DateTime created)
    {
        // Inserts nothing unless the category is a top-level chat that isn't deleted.
        const string sql = @"INSERT INTO adm_Component (TypeId, GroupType, IsPublic, Name, Hits, ParentId, InsertedBy, Inserted)
                        OUTPUT INSERTED.Id
                        SELECT	@chatTypeId, 'CONTENT', 0, @name, 0, category.Id, @userId, @created
                        FROM	adm_Component category
                        WHERE	category.Id = @categoryId
                            AND	category.TypeId = @chatTypeId
                            AND	category.ParentId IS NULL
                            AND	category.Deleted IS NULL";

        _log.LogInformation("[{Class}.{Method}] Create thread '{Name}' in category {CategoryID}", _className, nameof(CreateThreadAsync), name, categoryID);

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();

        using var command = new SqlCommand(sql, connection);
        command.Parameters.AddWithValue("chatTypeId", ChatTypeID);
        command.Parameters.AddWithValue("name", name);
        command.Parameters.AddWithValue("categoryId", categoryID);
        command.Parameters.AddWithValue("userId", userID);
        command.Parameters.AddWithValue("created", created);

        var id = await command.ExecuteScalarAsync();
        if (id == null || id == DBNull.Value)
            throw new KeyNotFoundException($"Chat category {categoryID} not found.");

        return Convert.ToInt32(id);
    }

    public async Task DeleteThreadAsync(int threadID, int userID, DateTime deleted)
    {
        const string sql = @"UPDATE	adm_Component
                        SET	Deleted = @deleted, DeletedBy = @userId
                        WHERE	Id = @threadId
                            AND	TypeId = @chatTypeId
                            AND	Deleted IS NULL";

        _log.LogInformation("[{Class}.{Method}] Delete thread {ThreadID}", _className, nameof(DeleteThreadAsync), threadID);

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();

        using var command = new SqlCommand(sql, connection);
        command.Parameters.AddWithValue("deleted", deleted);
        command.Parameters.AddWithValue("userId", userID);
        command.Parameters.AddWithValue("threadId", threadID);
        command.Parameters.AddWithValue("chatTypeId", ChatTypeID);
        await command.ExecuteNonQueryAsync();
    }

    public async Task<int> AddMessageAsync(int threadID, int userID, string html, int? imageID, DateTime created)
    {
        // Inserts nothing unless the thread is a chat thread that isn't deleted.
        // scr_Text has a trigger, so OUTPUT needs INTO: SQL Server rejects a bare OUTPUT clause there.
        const string insertSql = @"DECLARE @inserted TABLE (Id int);
                        INSERT INTO scr_Text (ComponentId, TypeId, TextValue, ImageId, InsertedBy, Inserted)
                        OUTPUT INSERTED.Id INTO @inserted
                        SELECT	thread.Id, @bodyTypeId, @textValue, @imageId, @userId, @created
                        FROM	adm_Component thread
                        WHERE	thread.Id = @threadId
                            AND	thread.TypeId = @chatTypeId
                            AND	thread.Deleted IS NULL;
                        SELECT Id FROM @inserted;";
        // The legacy chat sorts threads by when they were last updated.
        const string touchThreadSql = @"UPDATE	adm_Component
                        SET	Updated = @created, UpdatedBy = @userId
                        WHERE	Id = @threadId";

        _log.LogInformation("[{Class}.{Method}] Add message to thread {ThreadID}", _className, nameof(AddMessageAsync), threadID);

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();
        using var transaction = connection.BeginTransaction();

        try
        {
            using var insertCommand = new SqlCommand(insertSql, connection, transaction);
            insertCommand.Parameters.AddWithValue("bodyTypeId", BodyTextTypeID);
            insertCommand.Parameters.AddWithValue("textValue", html);
            insertCommand.Parameters.Add("imageId", SqlDbType.Int).Value = (object?)imageID ?? DBNull.Value;
            insertCommand.Parameters.AddWithValue("userId", userID);
            insertCommand.Parameters.AddWithValue("created", created);
            insertCommand.Parameters.AddWithValue("threadId", threadID);
            insertCommand.Parameters.AddWithValue("chatTypeId", ChatTypeID);

            var id = await insertCommand.ExecuteScalarAsync();
            if (id == null || id == DBNull.Value)
                throw new KeyNotFoundException($"Chat thread {threadID} not found.");
            var messageID = Convert.ToInt32(id);

            using var touchThreadCommand = new SqlCommand(touchThreadSql, connection, transaction);
            touchThreadCommand.Parameters.AddWithValue("created", created);
            touchThreadCommand.Parameters.AddWithValue("userId", userID);
            touchThreadCommand.Parameters.AddWithValue("threadId", threadID);
            await touchThreadCommand.ExecuteNonQueryAsync();

            transaction.Commit();
            return messageID;
        }
        catch
        {
            transaction.Rollback();
            throw;
        }
    }

    public async Task<bool> UpdateMessageAsync(int threadID, int messageID, int userID, string html, int? imageID, DateTime updated)
    {
        const string sql = @"UPDATE	scr_Text
                        SET	TextValue = @textValue, ImageId = @imageId, Updated = @updated, UpdatedBy = @userId
                        WHERE	Id = @messageId
                            AND	ComponentId = @threadId
                            AND	TypeId = @bodyTypeId
                            AND	InsertedBy = @userId
                            AND	Deleted IS NULL";

        _log.LogInformation("[{Class}.{Method}] Update message {MessageID} in thread {ThreadID}", _className, nameof(UpdateMessageAsync), messageID, threadID);

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();

        using var command = new SqlCommand(sql, connection);
        command.Parameters.AddWithValue("textValue", html);
        command.Parameters.Add("imageId", SqlDbType.Int).Value = (object?)imageID ?? DBNull.Value;
        command.Parameters.AddWithValue("updated", updated);
        command.Parameters.AddWithValue("userId", userID);
        command.Parameters.AddWithValue("messageId", messageID);
        command.Parameters.AddWithValue("threadId", threadID);
        command.Parameters.AddWithValue("bodyTypeId", BodyTextTypeID);

        return await command.ExecuteNonQueryAsync() == 1;
    }

    public async Task<bool> DeleteMessageAsync(int threadID, int messageID, int userID, DateTime deleted)
    {
        const string sql = @"UPDATE	scr_Text
                        SET	Deleted = @deleted, DeletedBy = @userId
                        WHERE	Id = @messageId
                            AND	ComponentId = @threadId
                            AND	TypeId = @bodyTypeId
                            AND	InsertedBy = @userId
                            AND	Deleted IS NULL";

        _log.LogInformation("[{Class}.{Method}] Delete message {MessageID} in thread {ThreadID}", _className, nameof(DeleteMessageAsync), messageID, threadID);

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();

        using var command = new SqlCommand(sql, connection);
        command.Parameters.AddWithValue("deleted", deleted);
        command.Parameters.AddWithValue("userId", userID);
        command.Parameters.AddWithValue("messageId", messageID);
        command.Parameters.AddWithValue("threadId", threadID);
        command.Parameters.AddWithValue("bodyTypeId", BodyTextTypeID);

        return await command.ExecuteNonQueryAsync() == 1;
    }

    private static SqlCommand CreateMessageCommand(string sql, SqlConnection connection)
    {
        var command = new SqlCommand(sql, connection);
        command.Parameters.AddWithValue("chatTypeId", ChatTypeID);
        command.Parameters.AddWithValue("bodyTypeId", BodyTextTypeID);
        return command;
    }

    internal static ChatMessage ParseMessage(SqlDataReader reader) => new()
    {
        ID = Convert.ToInt32(reader["Id"]),
        ThreadID = Convert.ToInt32(reader["ComponentId"]),
        UserID = Convert.ToInt32(reader["InsertedBy"]),
        Username = reader["Username"]?.ToString() ?? string.Empty,
        AuthorImageID = reader["AuthorImageID"] == DBNull.Value ? null : Convert.ToInt32(reader["AuthorImageID"]),
        Text = reader["TextValue"]?.ToString() ?? string.Empty,
        ImageID = reader["ImageId"] == DBNull.Value ? null : Convert.ToInt32(reader["ImageId"]),
        // Stored as Icelandic local time, which is UTC all year.
        Inserted = DateTime.SpecifyKind(Convert.ToDateTime(reader["Inserted"]), DateTimeKind.Utc),
        Updated = reader["Updated"] == DBNull.Value ? null : DateTime.SpecifyKind(Convert.ToDateTime(reader["Updated"]), DateTimeKind.Utc),
    };
}
