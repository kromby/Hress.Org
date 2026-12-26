using Ez.Hress.Events.Entities;
using Ez.Hress.Events.UseCases;
using Ez.Hress.Shared.DataAccess;
using Ez.Hress.Shared.Entities;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Logging;

namespace Ez.Hress.Events.DataAccess;

// Hardhead nights and dinner parties are both rep_Event rows. sch_Event.RepEventId connects an event to one.
// See api/sql/2026-12-26-sch_Event-RepEventId.sql.
public class EventConnectionSqlDataAccess : IEventConnectionDataAccess
{
    internal const int DinnerPartyTypeId = 56;

    // The years that the Hardhead nights belong to have the nights' type, but no parent.
    // The teams of a dinner party have the parties' type, and the party as their parent.
    internal const string IsNight = "(connected.TypeId = 49 AND connected.ParentId IS NOT NULL)";
    internal const string IsDinnerParty = "(connected.TypeId = 56 AND connected.ParentId IS NULL)";

    private const string SelectSql = @"DECLARE @nightLocation int = (SELECT TOP 1 Id FROM gen_Type WHERE Shortcode = 'REP_T_LOCATION' AND Deleted IS NULL);
                        SELECT	connected.Id, connected.TypeId, connected.Number, connected.[Date], loc.TextValue 'Location'
                        FROM	rep_Event connected
                        OUTER APPLY (SELECT TOP 1 t.TextValue FROM rep_Text t WHERE t.EventId = connected.Id
                            AND t.TypeId = CASE connected.TypeId WHEN 56 THEN 67 ELSE @nightLocation END ORDER BY t.Id) loc
                        WHERE	((" + IsNight + " AND connected.[Date] >= @nightsFrom) OR " + IsDinnerParty + @")
                            AND	NOT EXISTS (SELECT 1 FROM sch_Event other WHERE other.RepEventId = connected.Id AND other.Id <> @eventId)";

    // 52 = guest, 53 = host. User 2646 is left out, as in the nights' guest counts.
    private const string SelectAttendeesSql = @"SELECT	DISTINCT attendee.UserId
                        FROM	rep_User attendee
                        JOIN	rep_Event connected ON connected.Id = attendee.EventId
                        WHERE	" + IsNight + @"
                            AND	connected.[Date] >= @from AND connected.[Date] < @to
                            AND	attendee.TypeId IN (52, 53) AND attendee.UserId <> 2646";

    private readonly string _connectionString;
    private readonly ILogger<EventConnectionSqlDataAccess> _log;

    public EventConnectionSqlDataAccess(DbConnectionInfo dbConnection, ILogger<EventConnectionSqlDataAccess> log)
    {
        _connectionString = dbConnection.ConnectionString;
        _log = log;
    }

    public async Task<IList<ConnectableNight>> GetConnectableNights(int? eventId, DateTime nightsFrom)
    {
        _log.LogInformation("[{Class}.{Method}] eventId: {EventId}, nightsFrom: {NightsFrom}", nameof(EventConnectionSqlDataAccess), nameof(GetConnectableNights), eventId, nightsFrom);

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();

        using var command = new SqlCommand(SelectSql, connection);
        command.Parameters.AddWithValue("@eventId", eventId ?? 0);
        command.Parameters.AddWithValue("@nightsFrom", nightsFrom);

        var list = new List<ConnectableNight>();
        using var reader = await command.ExecuteReaderAsync();
        var location = reader.GetOrdinal("Location");
        while (await reader.ReadAsync())
        {
            list.Add(new ConnectableNight(GetConnectionType(SqlHelper.GetInt(reader, "TypeId")), SqlHelper.GetInt(reader, "Id"),
                SqlHelper.GetInt(reader, "Number"), SqlHelper.GetDateTime(reader, "Date"), reader.IsDBNull(location) ? null : reader.GetString(location)));
        }

        return list;
    }

    public async Task<IList<int>> GetHardheadAttendeeIds(DateTime from, DateTime to)
    {
        _log.LogInformation("[{Class}.{Method}] from: {From}, to: {To}", nameof(EventConnectionSqlDataAccess), nameof(GetHardheadAttendeeIds), from, to);

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();

        using var command = new SqlCommand(SelectAttendeesSql, connection);
        command.Parameters.AddWithValue("@from", from);
        command.Parameters.AddWithValue("@to", to);

        var list = new List<int>();
        using var reader = await command.ExecuteReaderAsync();
        while (await reader.ReadAsync())
        {
            list.Add(SqlHelper.GetInt(reader, "UserId"));
        }

        return list;
    }

    internal static string GetConnectionType(int typeId) => typeId == DinnerPartyTypeId ? ConnectionTypes.DinnerParty : ConnectionTypes.Hardhead;
}
