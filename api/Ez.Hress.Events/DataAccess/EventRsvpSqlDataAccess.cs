using Ez.Hress.Events.Entities;
using Ez.Hress.Events.UseCases;
using Ez.Hress.Shared.DataAccess;
using Ez.Hress.Shared.Entities;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Logging;

namespace Ez.Hress.Events.DataAccess;

// Answers are sch_User rows, one per member and event, whose type is the answer.
// sch_User also connects users to quotes, with another type. See api/sql/2026-12-25-gen_Type-EventRsvp.sql.
public class EventRsvpSqlDataAccess : IEventRsvpDataAccess
{
    private static readonly Dictionary<string, string> ShortcodeByAnswer = new()
    {
        [RsvpAnswers.Yes] = "SCH_RSVP_YES",
        [RsvpAnswers.Maybe] = "SCH_RSVP_MAYBE",
        [RsvpAnswers.No] = "SCH_RSVP_NO",
    };

    private const string RsvpTypes = "SELECT Id FROM gen_Type WHERE Shortcode IN ('SCH_RSVP_YES', 'SCH_RSVP_MAYBE', 'SCH_RSVP_NO') AND Deleted IS NULL";

    private const string SelectSql = @"SELECT	answer.UserId, answerType.Shortcode, COALESCE(answer.Updated, answer.Inserted) 'Answered', member.Username,
                            (SELECT MAX(photo.ImageId) FROM upf_Image photo WHERE photo.UserId = member.Id AND photo.TypeId = 14) 'PhotoId'
                        FROM	sch_User answer
                        JOIN	gen_Type answerType ON answerType.Id = answer.TypeId
                        JOIN	adm_User member ON member.Id = answer.UserId
                        WHERE	answer.EventId = @eventId
                            AND	answer.TypeId IN (" + RsvpTypes + @")
                        ORDER BY answer.Id";

    // Locks the event first, so two quick clicks can't both find that there is no answer and insert one each.
    private const string SaveSql = @"DECLARE @typeId int = (SELECT Id FROM gen_Type WHERE Shortcode = @shortcode AND Deleted IS NULL);
                        IF @typeId IS NULL
                        BEGIN
                            ;THROW 50000, 'A gen_Type for event answers is missing. See api/sql/2026-12-25-gen_Type-EventRsvp.sql.', 1;
                        END

                        DECLARE @lockedId int = (SELECT Id FROM sch_Event WITH (UPDLOCK, HOLDLOCK) WHERE Id = @eventId);
                        IF @lockedId IS NULL
                            RETURN;

                        DECLARE @answerId int = (SELECT MIN(Id) FROM sch_User WHERE EventId = @eventId AND UserId = @userId AND TypeId IN (" + RsvpTypes + @"));
                        IF @answerId IS NULL
                            INSERT INTO sch_User (EventId, TypeId, UserId, Inserted, InsertedBy)
                            VALUES (@eventId, @typeId, @userId, @saved, @userId);
                        ELSE
                            UPDATE sch_User SET TypeId = @typeId, Updated = @saved, UpdatedBy = @userId
                            WHERE Id = @answerId AND TypeId <> @typeId;";

    private readonly string _connectionString;
    private readonly ILogger<EventRsvpSqlDataAccess> _log;

    public EventRsvpSqlDataAccess(DbConnectionInfo dbConnection, ILogger<EventRsvpSqlDataAccess> log)
    {
        _connectionString = dbConnection.ConnectionString;
        _log = log;
    }

    public async Task<IList<EventRsvp>> GetRsvps(int eventId)
    {
        _log.LogInformation("[{Class}.{Method}] eventId: {EventId}", nameof(EventRsvpSqlDataAccess), nameof(GetRsvps), eventId);

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();

        using var command = new SqlCommand(SelectSql, connection);
        command.Parameters.AddWithValue("@eventId", eventId);

        var list = new List<EventRsvp>();
        using var reader = await command.ExecuteReaderAsync();
        while (await reader.ReadAsync())
        {
            list.Add(ParseRsvp(reader));
        }

        return list;
    }

    public async Task SaveRsvp(int eventId, int userId, string answer, DateTime saved)
    {
        _log.LogInformation("[{Class}.{Method}] eventId: {EventId}, userId: {UserId}", nameof(EventRsvpSqlDataAccess), nameof(SaveRsvp), eventId, userId);

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();
        // Rolled back on dispose unless it was committed.
        using var transaction = connection.BeginTransaction();

        using var command = new SqlCommand(SaveSql, connection, transaction);
        command.Parameters.AddWithValue("@shortcode", ShortcodeByAnswer[answer]);
        command.Parameters.AddWithValue("@eventId", eventId);
        command.Parameters.AddWithValue("@userId", userId);
        command.Parameters.AddWithValue("@saved", saved);
        await command.ExecuteNonQueryAsync();

        await transaction.CommitAsync();
    }

    private static EventRsvp ParseRsvp(SqlDataReader reader)
    {
        // The column can be padded with spaces.
        var shortcode = reader.GetString(reader.GetOrdinal("Shortcode")).Trim();
        return new EventRsvp
        {
            User = new UserBasicEntity
            {
                ID = SqlHelper.GetInt(reader, "UserId"),
                Username = reader.GetString(reader.GetOrdinal("Username")),
                ProfilePhotoId = SqlHelper.GetInt(reader, "PhotoId"),
            },
            Answer = ShortcodeByAnswer.First(pair => pair.Value.Equals(shortcode, StringComparison.OrdinalIgnoreCase)).Key,
            Answered = SqlHelper.GetDateTime(reader, "Answered"),
        };
    }
}
