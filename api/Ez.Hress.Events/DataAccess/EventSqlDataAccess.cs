using Ez.Hress.Events.Entities;
using Ez.Hress.Events.UseCases;
using Ez.Hress.Shared.DataAccess;
using Ez.Hress.Shared.Entities;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Logging;

namespace Ez.Hress.Events.DataAccess;

// Events are sch_Event rows of type SCH_COMING, with their texts in sch_Text and dates in sch_Date,
// as on the old web. sch_Event also holds other types, such as quotes and polls.
public class EventSqlDataAccess : IEventDataAccess
{
    private const string EventType = "SCH_COMING";
    private const string NameType = "TXT_BODY";
    private const string DescriptionType = "TXT_DSCPRT";
    private const string LocationType = "TXT_LOCATION";
    private const string LinkType = "TXT_FILMURL";
    private const string DateType = "SCH_DATE";
    private const string ShownFromType = "SCH_DISPL";

    private static readonly string[] Shortcodes = [EventType, NameType, DescriptionType, LocationType, LinkType, DateType, ShownFromType];

    // TOP 1 because an event can have more than one row of a type, and must still only appear once.
    // The oldest row wins, as on the old web.
    // Rows in sch_Text can be marked as deleted. Those are neither shown nor changed.
    private const string EventTables = @"
                        FROM	sch_Event ev
                        CROSS APPLY (SELECT TOP 1 d.[Date] FROM sch_Date d WHERE d.EventId = ev.Id AND d.TypeId = @SCH_DATE AND d.[Date] IS NOT NULL ORDER BY d.Id) eventDate
                        OUTER APPLY (SELECT TOP 1 d.[Date], COALESCE(d.Updated, d.Inserted) Saved FROM sch_Date d WHERE d.EventId = ev.Id AND d.TypeId = @SCH_DISPL ORDER BY d.Id) shownFrom
                        OUTER APPLY (SELECT TOP 1 t.TextValue FROM sch_Text t WHERE t.EventId = ev.Id AND t.TypeId = @TXT_BODY AND t.Deleted IS NULL ORDER BY t.Id) name
                        OUTER APPLY (SELECT TOP 1 t.TextValue FROM sch_Text t WHERE t.EventId = ev.Id AND t.TypeId = @TXT_DSCPRT AND t.Deleted IS NULL ORDER BY t.Id) descr
                        OUTER APPLY (SELECT TOP 1 t.TextValue FROM sch_Text t WHERE t.EventId = ev.Id AND t.TypeId = @TXT_LOCATION AND t.Deleted IS NULL ORDER BY t.Id) loc
                        OUTER APPLY (SELECT TOP 1 t.TextValue FROM sch_Text t WHERE t.EventId = ev.Id AND t.TypeId = @TXT_FILMURL AND t.Deleted IS NULL ORDER BY t.Id) link
                        WHERE	ev.TypeId = @SCH_COMING";

    private const string EventColumns = @"ev.Id, eventDate.[Date] 'EventDate', name.TextValue 'Name', descr.TextValue 'Description', loc.TextValue 'Location', link.TextValue 'Link'";

    // Events are only for logged-in users, so they are never saved as public, which is the column's default.
    // The old tables can have triggers, and then OUTPUT only works with INTO.
    private const string InsertEventSql = @"DECLARE @inserted TABLE (Id int);
                        INSERT INTO sch_Event (TypeId, IsPublic, Inserted, InsertedBy)
                        OUTPUT INSERTED.Id INTO @inserted
                        VALUES (@TypeId, 0, @Saved, @SavedBy);
                        SELECT Id FROM @inserted;";

    private const string InsertTextSql = @"INSERT INTO sch_Text (EventId, TypeId, TextValue, Inserted, InsertedBy)
                        VALUES (@EventId, @TypeId, @Value, @Saved, @SavedBy);";

    private const string InsertDateSql = @"INSERT INTO sch_Date (EventId, TypeId, [Date], Inserted, InsertedBy)
                        VALUES (@EventId, @TypeId, @Value, @Saved, @SavedBy);";

    // @@ROWCOUNT is read because the count ExecuteNonQuery returns includes rows changed by triggers.
    private const string UpdateEventSql = @"UPDATE sch_Event
                        SET IsPublic = 0, Updated = @Saved, UpdatedBy = @SavedBy
                        WHERE Id = @EventId AND TypeId = @TypeId;
                        SELECT @@ROWCOUNT;";

    // Reads use the oldest row of a type, so that one is updated and any duplicates are deleted.
    // Statements that would change nothing are skipped, as triggers fire on them too.
    private const string SaveTextSql = @"DECLARE @oldest int = (SELECT MIN(Id) FROM sch_Text WHERE EventId = @EventId AND TypeId = @TypeId AND Deleted IS NULL);
                        IF @oldest IS NULL
                        BEGIN
                        " + InsertTextSql + @"
                        END
                        ELSE
                        BEGIN
                            IF EXISTS (SELECT 1 FROM sch_Text WHERE EventId = @EventId AND TypeId = @TypeId AND Deleted IS NULL AND Id <> @oldest)
                                DELETE FROM sch_Text WHERE EventId = @EventId AND TypeId = @TypeId AND Deleted IS NULL AND Id <> @oldest;
                            UPDATE sch_Text SET TextValue = @Value, Updated = @Saved, UpdatedBy = @SavedBy WHERE Id = @oldest;
                        END";

    // A date that stays the same keeps its Updated, which GetEventsToNotify uses.
    private const string SaveDateSql = @"DECLARE @oldest int = (SELECT MIN(Id) FROM sch_Date WHERE EventId = @EventId AND TypeId = @TypeId);
                        IF @oldest IS NULL
                        BEGIN
                        " + InsertDateSql + @"
                        END
                        ELSE
                        BEGIN
                            IF EXISTS (SELECT 1 FROM sch_Date WHERE EventId = @EventId AND TypeId = @TypeId AND Id <> @oldest)
                                DELETE FROM sch_Date WHERE EventId = @EventId AND TypeId = @TypeId AND Id <> @oldest;
                            UPDATE sch_Date SET [Date] = @Value, Updated = @Saved, UpdatedBy = @SavedBy WHERE Id = @oldest AND ([Date] IS NULL OR [Date] <> @Value);
                        END";

    private const string DeleteTextSql = "DELETE FROM sch_Text WHERE EventId = @EventId AND TypeId = @TypeId AND Deleted IS NULL";

    private readonly string _connectionString;
    private readonly ILogger<EventSqlDataAccess> _log;

    public EventSqlDataAccess(DbConnectionInfo dbConnection, ILogger<EventSqlDataAccess> log)
    {
        _connectionString = dbConnection.ConnectionString;
        _log = log;
    }

    public async Task<IList<Event>> GetUpcomingEvents(DateTime today, bool includeNotShown, int top)
    {
        const string sql = "SELECT TOP (@top) " + EventColumns + EventTables + @"
                            AND	eventDate.[Date] >= @today
                            AND	(@includeNotShown = 1 OR shownFrom.[Date] < @tomorrow)
                        ORDER BY eventDate.[Date], ev.Id";

        _log.LogInformation("[{Class}.{Method}] today: {Today}, includeNotShown: {IncludeNotShown}, top: {Top}",
            nameof(EventSqlDataAccess), nameof(GetUpcomingEvents), today, includeNotShown, top);

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();
        var typeIds = await GetTypeIds(connection);

        using var command = new SqlCommand(sql, connection);
        AddTypeParameters(command, typeIds);
        command.Parameters.AddWithValue("@top", top);
        command.Parameters.AddWithValue("@today", today);
        command.Parameters.AddWithValue("@tomorrow", today.AddDays(1));
        command.Parameters.AddWithValue("@includeNotShown", includeNotShown);

        var list = new List<Event>();
        using var reader = await command.ExecuteReaderAsync();
        while (await reader.ReadAsync())
        {
            list.Add(ParseEvent(reader));
        }

        return list;
    }

    public async Task<IList<Event>> GetEventsToNotify(DateTime day)
    {
        const string sql = "SELECT " + EventColumns + ", ev.Inserted, ev.InsertedBy, shownFrom.[Date] 'ShownFrom', shownFrom.Saved 'ShownFromSaved'" + EventTables + @"
                            AND	eventDate.[Date] >= @day
                            AND	(eventDate.[Date] < @nextDay OR (shownFrom.[Date] >= @day AND shownFrom.[Date] < @nextDay))
                        ORDER BY eventDate.[Date], ev.Id";

        _log.LogInformation("[{Class}.{Method}] day: {Day}", nameof(EventSqlDataAccess), nameof(GetEventsToNotify), day);

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();
        var typeIds = await GetTypeIds(connection);

        using var command = new SqlCommand(sql, connection);
        AddTypeParameters(command, typeIds);
        command.Parameters.AddWithValue("@day", day);
        command.Parameters.AddWithValue("@nextDay", day.AddDays(1));

        var list = new List<Event>();
        using var reader = await command.ExecuteReaderAsync();
        while (await reader.ReadAsync())
        {
            var entity = ParseEvent(reader);
            entity.Inserted = SqlHelper.GetDateTimeNullable(reader, "Inserted") ?? DateTime.MinValue;
            entity.InsertedBy = SqlHelper.GetInt(reader, "InsertedBy");
            entity.ShownFrom = SqlHelper.GetDateTimeNullable(reader, "ShownFrom");
            entity.ShownFromSaved = SqlHelper.GetDateTimeNullable(reader, "ShownFromSaved");
            list.Add(entity);
        }

        return list;
    }

    public async Task<Event?> GetEvent(int id)
    {
        const string sql = "SELECT " + EventColumns + ", ev.InsertedBy, shownFrom.[Date] 'ShownFrom'" + EventTables + @"
                            AND	ev.Id = @id";

        _log.LogInformation("[{Class}.{Method}] id: {Id}", nameof(EventSqlDataAccess), nameof(GetEvent), id);

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();
        var typeIds = await GetTypeIds(connection);

        using var command = new SqlCommand(sql, connection);
        AddTypeParameters(command, typeIds);
        command.Parameters.AddWithValue("@id", id);

        using var reader = await command.ExecuteReaderAsync();
        if (!await reader.ReadAsync())
            return null;

        var entity = ParseEvent(reader);
        entity.InsertedBy = SqlHelper.GetInt(reader, "InsertedBy");
        entity.ShownFrom = SqlHelper.GetDateTimeNullable(reader, "ShownFrom");
        return entity;
    }

    public async Task<int> CreateEvent(Event entity)
    {
        _log.LogInformation("[{Class}.{Method}] userId: {UserId}", nameof(EventSqlDataAccess), nameof(CreateEvent), entity.InsertedBy);

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();
        // Rolled back on dispose unless it was committed.
        using var transaction = connection.BeginTransaction();
        var typeIds = await GetTypeIds(connection, transaction);

        entity.ID = await InsertEvent(connection, transaction, typeIds[EventType], entity);

        foreach (var (type, text) in GetTexts(entity))
        {
            if (text != null)
                await ExecuteValueSql(InsertTextSql, connection, transaction, entity.ID, typeIds[type], text, entity.Inserted, entity.InsertedBy);
        }

        foreach (var (type, date) in GetDates(entity))
        {
            await ExecuteValueSql(InsertDateSql, connection, transaction, entity.ID, typeIds[type], date, entity.Inserted, entity.InsertedBy);
        }

        await transaction.CommitAsync();
        _log.LogInformation("[{Class}.{Method}] Created event '{Id}'", nameof(EventSqlDataAccess), nameof(CreateEvent), entity.ID);
        return entity.ID;
    }

    private static async Task<int> InsertEvent(SqlConnection connection, SqlTransaction transaction, int typeId, Event entity)
    {
        using var command = new SqlCommand(InsertEventSql, connection, transaction);
        command.Parameters.AddWithValue("@TypeId", typeId);
        command.Parameters.AddWithValue("@Saved", entity.Inserted);
        command.Parameters.AddWithValue("@SavedBy", entity.InsertedBy);

        return await command.ExecuteScalarAsync() is int id ? id : throw new InvalidOperationException("Failed to get the inserted event ID");
    }

    public async Task<bool> UpdateEvent(Event entity)
    {
        var updated = entity.Updated ?? throw new InvalidOperationException("Updated is required");
        var updatedBy = entity.UpdatedBy ?? throw new InvalidOperationException("UpdatedBy is required");

        _log.LogInformation("[{Class}.{Method}] id: {Id}, userId: {UserId}", nameof(EventSqlDataAccess), nameof(UpdateEvent), entity.ID, updatedBy);

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();
        // Rolled back on dispose unless it was committed.
        using var transaction = connection.BeginTransaction();
        var typeIds = await GetTypeIds(connection, transaction);

        // This must come first: it checks that the id is an upcoming event, so the statements below can't touch
        // the texts of a quote or a poll. It also locks the row, so two updates of the same event can't mix.
        if (!await UpdateEventRow(connection, transaction, typeIds[EventType], entity, updated, updatedBy))
            return false;

        foreach (var (type, text) in GetTexts(entity))
        {
            if (text == null)
                await DeleteText(connection, transaction, entity.ID, typeIds[type]);
            else
                await ExecuteValueSql(SaveTextSql, connection, transaction, entity.ID, typeIds[type], text, updated, updatedBy);
        }

        foreach (var (type, date) in GetDates(entity))
        {
            await ExecuteValueSql(SaveDateSql, connection, transaction, entity.ID, typeIds[type], date, updated, updatedBy);
        }

        await transaction.CommitAsync();
        _log.LogInformation("[{Class}.{Method}] Updated event '{Id}'", nameof(EventSqlDataAccess), nameof(UpdateEvent), entity.ID);
        return true;
    }

    private static async Task<bool> UpdateEventRow(SqlConnection connection, SqlTransaction transaction, int typeId, Event entity, DateTime updated, int updatedBy)
    {
        using var command = new SqlCommand(UpdateEventSql, connection, transaction);
        command.Parameters.AddWithValue("@EventId", entity.ID);
        command.Parameters.AddWithValue("@TypeId", typeId);
        command.Parameters.AddWithValue("@Saved", updated);
        command.Parameters.AddWithValue("@SavedBy", updatedBy);
        return await command.ExecuteScalarAsync() is 1;
    }

    private static async Task DeleteText(SqlConnection connection, SqlTransaction transaction, int eventId, int typeId)
    {
        using var command = new SqlCommand(DeleteTextSql, connection, transaction);
        command.Parameters.AddWithValue("@EventId", eventId);
        command.Parameters.AddWithValue("@TypeId", typeId);
        await command.ExecuteNonQueryAsync();
    }

    private static (string Type, string? Text)[] GetTexts(Event entity) =>
    [
        (NameType, entity.Name),
        (DescriptionType, entity.Description),
        (LocationType, entity.Location),
        (LinkType, entity.Link),
    ];

    private static (string Type, DateTime Date)[] GetDates(Event entity) =>
    [
        (DateType, entity.Date),
        (ShownFromType, entity.ShownFrom ?? throw new InvalidOperationException("ShownFrom is required")),
    ];

    // Runs a statement for one text or date row of an event.
    private static async Task ExecuteValueSql(string sql, SqlConnection connection, SqlTransaction transaction, int eventId, int typeId, object value, DateTime saved, int savedBy)
    {
        using var command = new SqlCommand(sql, connection, transaction);
        command.Parameters.AddWithValue("@EventId", eventId);
        command.Parameters.AddWithValue("@TypeId", typeId);
        command.Parameters.AddWithValue("@Value", value);
        command.Parameters.AddWithValue("@Saved", saved);
        command.Parameters.AddWithValue("@SavedBy", savedBy);
        await command.ExecuteNonQueryAsync();
    }

    // Each type id is passed as a parameter named after its shortcode.
    private static void AddTypeParameters(SqlCommand command, Dictionary<string, int> typeIds)
    {
        foreach (var (shortcode, id) in typeIds)
        {
            command.Parameters.AddWithValue($"@{shortcode}", id);
        }
    }

    // Type ids are resolved by shortcode, as the old web did, rather than hardcoded.
    private static async Task<Dictionary<string, int>> GetTypeIds(SqlConnection connection, SqlTransaction? transaction = null)
    {
        var parameterNames = Shortcodes.Select((_, index) => $"@code{index}");
        var sql = $"SELECT Id, Shortcode FROM gen_Type WHERE Shortcode IN ({string.Join(", ", parameterNames)}) AND Deleted IS NULL";

        using var command = new SqlCommand(sql, connection, transaction);
        for (var index = 0; index < Shortcodes.Length; index++)
        {
            command.Parameters.AddWithValue($"@code{index}", Shortcodes[index]);
        }

        var rows = new List<(string Shortcode, int Id)>();
        using (var reader = await command.ExecuteReaderAsync())
        {
            while (await reader.ReadAsync())
            {
                // The column can be padded with spaces.
                rows.Add((reader.GetString(1).Trim(), reader.GetInt32(0)));
            }
        }

        return Shortcodes.ToDictionary(shortcode => shortcode, shortcode => GetSingleId(rows, shortcode));
    }

    private static int GetSingleId(List<(string Shortcode, int Id)> rows, string shortcode)
    {
        var ids = rows.Where(row => string.Equals(row.Shortcode, shortcode, StringComparison.OrdinalIgnoreCase)).Select(row => row.Id).ToList();
        if (ids.Count != 1)
            throw new InvalidOperationException($"Expected exactly one gen_Type with shortcode '{shortcode}' but found {ids.Count}");

        return ids[0];
    }

    private static Event ParseEvent(SqlDataReader reader) => new()
    {
        ID = SqlHelper.GetInt(reader, "Id"),
        Name = GetText(reader, "Name") ?? string.Empty,
        Description = GetText(reader, "Description"),
        Location = GetText(reader, "Location"),
        Link = GetText(reader, "Link"),
        Date = SqlHelper.GetDateTime(reader, "EventDate"),
    };

    private static string? GetText(SqlDataReader reader, string columnName)
    {
        var ordinal = reader.GetOrdinal(columnName);
        if (reader.IsDBNull(ordinal))
            return null;

        var text = reader.GetString(ordinal);
        return string.IsNullOrWhiteSpace(text) ? null : text;
    }
}
