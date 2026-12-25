using Ez.Hress.Events.UseCases;
using Ez.Hress.Shared.Entities;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Logging;

namespace Ez.Hress.Events.DataAccess;

// sch_Event.ChatThreadId is the event's thread in adm_Component. See api/sql/2026-12-25-sch_Event-ChatThreadId.sql.
public class EventChatSqlDataAccess : IEventChatDataAccess
{
    private const string SelectSql = "SELECT ChatThreadId FROM sch_Event WHERE Id = @eventId";

    // @@ROWCOUNT is read because the count ExecuteNonQuery returns includes rows changed by triggers.
    private const string SaveSql = @"UPDATE sch_Event SET ChatThreadId = @threadId
                        WHERE Id = @eventId AND ChatThreadId IS NULL;
                        SELECT @@ROWCOUNT;";

    private readonly string _connectionString;
    private readonly ILogger<EventChatSqlDataAccess> _log;

    public EventChatSqlDataAccess(DbConnectionInfo dbConnection, ILogger<EventChatSqlDataAccess> log)
    {
        _connectionString = dbConnection.ConnectionString;
        _log = log;
    }

    public async Task<int?> GetThreadId(int eventId)
    {
        _log.LogInformation("[{Class}.{Method}] eventId: {EventId}", nameof(EventChatSqlDataAccess), nameof(GetThreadId), eventId);

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();

        using var command = new SqlCommand(SelectSql, connection);
        command.Parameters.AddWithValue("@eventId", eventId);

        return await command.ExecuteScalarAsync() is int threadId ? threadId : null;
    }

    public async Task<bool> TrySetThreadId(int eventId, int threadId)
    {
        _log.LogInformation("[{Class}.{Method}] eventId: {EventId}, threadId: {ThreadId}", nameof(EventChatSqlDataAccess), nameof(TrySetThreadId), eventId, threadId);

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();

        using var command = new SqlCommand(SaveSql, connection);
        command.Parameters.AddWithValue("@eventId", eventId);
        command.Parameters.AddWithValue("@threadId", threadId);

        return await command.ExecuteScalarAsync() is 1;
    }
}
