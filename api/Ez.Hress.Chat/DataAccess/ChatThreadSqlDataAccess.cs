using Ez.Hress.Chat.Entities;
using Ez.Hress.Chat.UseCases;
using Ez.Hress.Shared.Entities;
using Microsoft.Extensions.Logging;
using System.Data;
using System.Data.SqlClient;

namespace Ez.Hress.Chat.DataAccess;

// Categories are adm_Component rows (TypeId 10) without a parent, and chats are the rows
// below them. Those with access to a private chat are in adm_Access. See ChatSqlDataAccess.
public class ChatThreadSqlDataAccess : IChatThreadDataAccess
{
    // Two results: the chats, then who has access to them.
    private const string SelectThreads = @"SELECT	thread.Id, thread.Name, thread.ParentId, thread.IsPublic, thread.InsertedBy, thread.Inserted,
                                COALESCE(counts.MessageCount, 0) 'MessageCount', latest.Inserted 'LatestInserted',
                                lastUser.Id 'LastUserID', lastUser.Username 'LastUsername', userPhoto.ImageId 'LastUserImageID'
                        FROM	adm_Component thread
                        JOIN	adm_Component category ON category.Id = thread.ParentId AND category.TypeId = @chatTypeId AND category.ParentId IS NULL AND category.Deleted IS NULL
                        LEFT OUTER JOIN	(SELECT msg.ComponentId, COUNT(*) MessageCount
                                FROM scr_Text msg
                                WHERE msg.TypeId = @bodyTypeId AND msg.Deleted IS NULL
                                GROUP BY msg.ComponentId) counts ON counts.ComponentId = thread.Id
                        OUTER APPLY (SELECT TOP 1 msg.Inserted, msg.InsertedBy
                                FROM scr_Text msg
                                WHERE msg.ComponentId = thread.Id AND msg.TypeId = @bodyTypeId AND msg.Deleted IS NULL
                                ORDER BY msg.Inserted DESC, msg.Id DESC) latest
                        LEFT OUTER JOIN	adm_User lastUser ON lastUser.Id = COALESCE(latest.InsertedBy, thread.InsertedBy)
                        OUTER APPLY (SELECT TOP 1 photo.ImageId FROM upf_Image photo WHERE photo.UserId = lastUser.Id AND photo.TypeId = 14 ORDER BY photo.Id DESC) userPhoto
                        WHERE	thread.TypeId = @chatTypeId
                            AND	thread.Deleted IS NULL
                            AND	(@threadId IS NULL OR thread.Id = @threadId);

                        SELECT	access.ComponentId, access.UserId
                        FROM	adm_Access access
                        JOIN	adm_Component thread ON thread.Id = access.ComponentId AND thread.TypeId = @chatTypeId AND thread.Deleted IS NULL
                        WHERE	access.Deleted IS NULL
                            AND	access.UserId IS NOT NULL
                            AND	(@threadId IS NULL OR thread.Id = @threadId);";

    private readonly string _connectionString;
    private readonly ILogger<ChatThreadSqlDataAccess> _log;
    private readonly string _className;

    public ChatThreadSqlDataAccess(DbConnectionInfo dbConnection, ILogger<ChatThreadSqlDataAccess> log)
    {
        _connectionString = dbConnection.ConnectionString;
        _log = log;
        _className = nameof(ChatThreadSqlDataAccess);
    }

    public async Task<IList<ChatCategory>> GetCategoriesAsync()
    {
        const string sql = @"SELECT	Id, Name, IsPublic
                        FROM	adm_Component
                        WHERE	TypeId = @chatTypeId
                            AND	ParentId IS NULL
                            AND	Deleted IS NULL";

        _log.LogInformation("[{Class}.{Method}] Get categories", _className, nameof(GetCategoriesAsync));

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();

        using var command = CreateCommand(sql, connection);

        var list = new List<ChatCategory>();
        using var reader = await command.ExecuteReaderAsync();
        while (await reader.ReadAsync())
        {
            list.Add(new ChatCategory(Convert.ToInt32(reader["Id"]), reader["Name"]?.ToString() ?? string.Empty, Convert.ToBoolean(reader["IsPublic"])));
        }

        return list;
    }

    public async Task<IList<ChatThread>> GetThreadsAsync()
    {
        _log.LogInformation("[{Class}.{Method}] Get all chats", _className, nameof(GetThreadsAsync));

        return await ReadThreadsAsync(null);
    }

    public async Task<ChatThread?> GetThreadAsync(int threadID)
    {
        _log.LogInformation("[{Class}.{Method}] Get chat {ThreadID}", _className, nameof(GetThreadAsync), threadID);

        return (await ReadThreadsAsync(threadID)).SingleOrDefault();
    }

    public async Task<IList<ChatMessageText>> FindMessagesAsync(IReadOnlyList<IReadOnlyList<string>> words)
    {
        _log.LogInformation("[{Class}.{Method}] Find messages with {Count} words", _className, nameof(FindMessagesAsync), words.Count);

        if (words.Count == 0)
            return [];

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();

        using var command = CreateCommand(string.Empty, connection);
        // One parameter for each form of each word: @word0form0, @word0form1, ...
        var conditions = new List<string>();
        for (var word = 0; word < words.Count; word++)
        {
            var forms = new List<string>();
            for (var form = 0; form < words[word].Count; form++)
            {
                var name = $"word{word}form{form}";
                // The words are in lower case. Comparing bytes is about four times faster than the column's own collation.
                forms.Add($@"LOWER(msg.TextValue) COLLATE Latin1_General_BIN2 LIKE @{name} ESCAPE '\'");
                command.Parameters.AddWithValue(name, $"%{ChatSearch.EscapeLike(words[word][form])}%");
            }

            conditions.Add($"({string.Join(" OR ", forms)})");
        }

        command.CommandText = $@"SELECT	msg.ComponentId, msg.TextValue
                        FROM	scr_Text msg
                        JOIN	adm_Component thread ON thread.Id = msg.ComponentId AND thread.TypeId = @chatTypeId AND thread.Deleted IS NULL
                        WHERE	msg.TypeId = @bodyTypeId
                            AND	msg.Deleted IS NULL
                            AND	{string.Join(" AND ", conditions)}";

        var list = new List<ChatMessageText>();
        using var reader = await command.ExecuteReaderAsync();
        while (await reader.ReadAsync())
        {
            list.Add(new ChatMessageText(Convert.ToInt32(reader["ComponentId"]), reader["TextValue"]?.ToString() ?? string.Empty));
        }

        return list;
    }

    public async Task<int> CreatePublicThreadAsync(int categoryID, string name, int userID, DateTime created)
    {
        // Inserts nothing unless the category is a public one that isn't deleted.
        const string sql = @"INSERT INTO adm_Component (TypeId, GroupType, IsPublic, Name, Hits, ParentId, InsertedBy, Inserted)
                        OUTPUT INSERTED.Id
                        SELECT	@chatTypeId, 'CONTENT', 1, @name, 0, category.Id, @userId, @created
                        FROM	adm_Component category
                        WHERE	category.Id = @categoryId
                            AND	category.TypeId = @chatTypeId
                            AND	category.ParentId IS NULL
                            AND	category.IsPublic = 1
                            AND	category.Deleted IS NULL";

        _log.LogInformation("[{Class}.{Method}] Create chat in category {CategoryID}", _className, nameof(CreatePublicThreadAsync), categoryID);

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();

        using var command = CreateCommand(sql, connection);
        command.Parameters.AddWithValue("name", name);
        command.Parameters.AddWithValue("categoryId", categoryID);
        command.Parameters.AddWithValue("userId", userID);
        command.Parameters.AddWithValue("created", created);

        var id = await command.ExecuteScalarAsync();
        if (id == null || id == DBNull.Value)
            throw new KeyNotFoundException($"Public chat category {categoryID} not found.");

        return Convert.ToInt32(id);
    }

    public async Task<IList<ChatMessage>> GetMessagesBeforeAsync(int threadID, int? beforeMessageID, int count)
    {
        // The message to start before may have been deleted since it was read.
        const string sql = "SELECT\tTOP (@count) " + ChatSqlDataAccess.MessageQuery + @"
                            AND	msg.ComponentId = @threadId
                            AND	(@beforeId IS NULL OR EXISTS (SELECT 1 FROM scr_Text before
                                    WHERE before.Id = @beforeId AND before.ComponentId = @threadId
                                        AND (msg.Inserted < before.Inserted OR (msg.Inserted = before.Inserted AND msg.Id < before.Id))))
                        ORDER BY msg.Inserted DESC, msg.Id DESC";

        _log.LogInformation("[{Class}.{Method}] Get {Count} messages in chat {ThreadID} before {BeforeMessageID}", _className, nameof(GetMessagesBeforeAsync), count, threadID, beforeMessageID);

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();

        using var command = CreateCommand(sql, connection);
        command.Parameters.AddWithValue("count", count);
        command.Parameters.AddWithValue("threadId", threadID);
        command.Parameters.Add("beforeId", SqlDbType.Int).Value = (object?)beforeMessageID ?? DBNull.Value;

        var list = new List<ChatMessage>();
        using var reader = await command.ExecuteReaderAsync();
        while (await reader.ReadAsync())
        {
            list.Add(ChatSqlDataAccess.ParseMessage(reader));
        }

        return list;
    }

    private async Task<IList<ChatThread>> ReadThreadsAsync(int? threadID)
    {
        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();

        using var command = CreateCommand(SelectThreads, connection);
        command.Parameters.Add("threadId", SqlDbType.Int).Value = (object?)threadID ?? DBNull.Value;

        using var reader = await command.ExecuteReaderAsync();
        var threads = new List<ChatThread>();
        while (await reader.ReadAsync())
        {
            threads.Add(ParseThread(reader));
        }

        await reader.NextResultAsync();
        var members = new List<(int ThreadID, int UserID)>();
        while (await reader.ReadAsync())
        {
            members.Add((Convert.ToInt32(reader["ComponentId"]), Convert.ToInt32(reader["UserId"])));
        }

        var membersByThread = members.ToLookup(m => m.ThreadID, m => m.UserID);
        foreach (var thread in threads)
        {
            thread.MemberIDs = membersByThread[thread.ID].ToHashSet();
        }

        return threads;
    }

    private static SqlCommand CreateCommand(string sql, SqlConnection connection)
    {
        var command = new SqlCommand(sql, connection);
        command.Parameters.AddWithValue("chatTypeId", ChatSqlDataAccess.ChatTypeID);
        command.Parameters.AddWithValue("bodyTypeId", ChatSqlDataAccess.BodyTextTypeID);
        return command;
    }

    private static ChatThread ParseThread(SqlDataReader reader) => new()
    {
        ID = Convert.ToInt32(reader["Id"]),
        Name = reader["Name"]?.ToString() ?? string.Empty,
        CategoryID = Convert.ToInt32(reader["ParentId"]),
        IsPublic = Convert.ToBoolean(reader["IsPublic"]),
        CreatedBy = reader["InsertedBy"] == DBNull.Value ? 0 : Convert.ToInt32(reader["InsertedBy"]),
        // Stored as Icelandic local time, which is UTC all year.
        LastActivity = DateTime.SpecifyKind(Convert.ToDateTime(reader["LatestInserted"] == DBNull.Value ? reader["Inserted"] : reader["LatestInserted"]), DateTimeKind.Utc),
        MessageCount = Convert.ToInt32(reader["MessageCount"]),
        LastUser = reader["LastUserID"] == DBNull.Value ? null : new ChatUser(
            Convert.ToInt32(reader["LastUserID"]),
            reader["LastUsername"]?.ToString() ?? string.Empty,
            reader["LastUserImageID"] == DBNull.Value ? null : Convert.ToInt32(reader["LastUserImageID"])),
    };
}
