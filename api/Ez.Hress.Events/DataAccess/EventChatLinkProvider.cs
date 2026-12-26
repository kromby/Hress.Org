using Ez.Hress.Chat.UseCases;
using Ez.Hress.Shared.Entities;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Logging;

namespace Ez.Hress.Events.DataAccess;

// Links the chats about events to the events' pages.
public class EventChatLinkProvider : IChatLinkProvider
{
    private const string Sql = "SELECT Id, ChatThreadId FROM sch_Event WHERE ChatThreadId IS NOT NULL";

    private readonly string _connectionString;
    private readonly ILogger<EventChatLinkProvider> _log;

    public EventChatLinkProvider(int categoryId, DbConnectionInfo dbConnection, ILogger<EventChatLinkProvider> log)
    {
        CategoryID = categoryId;
        _connectionString = dbConnection.ConnectionString;
        _log = log;
    }

    public int CategoryID { get; }

    public async Task<IDictionary<int, string>> GetLinksAsync()
    {
        _log.LogInformation("[{Class}.{Method}] Get the events with a chat", nameof(EventChatLinkProvider), nameof(GetLinksAsync));

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();

        using var command = new SqlCommand(Sql, connection);
        var links = new Dictionary<int, string>();
        using var reader = await command.ExecuteReaderAsync();
        while (await reader.ReadAsync())
        {
            links[Convert.ToInt32(reader["ChatThreadId"])] = $"/events/{reader["Id"]}";
        }

        return links;
    }
}
