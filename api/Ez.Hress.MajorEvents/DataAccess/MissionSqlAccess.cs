using Ez.Hress.MajorEvents.Entities;
using Ez.Hress.MajorEvents.UseCases;
using Ez.Hress.Shared.DataAccess;
using Ez.Hress.Shared.Entities;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Logging;
using System.Data;

namespace Ez.Hress.MajorEvents.DataAccess;

public class MissionSqlAccess : IMissionDataAccess
{
    private const string _class = nameof(MissionSqlAccess);

    // All visits, or one when @id is given. Only a single visit gets its description.
    // Texts are picked one at a time, so that a visit with two of the same type isn't returned twice.
    private const string SelectMissions = @"SELECT	mission.Id, mission.Number, mission.Date, location.TextValue 'Location', description.TextValue 'Description',
                                        comments.CommentCount, ratings.AverageRating
                                FROM	rep_Event mission
                                JOIN	gen_Type typ ON typ.Id = mission.TypeId AND RTRIM(typ.Shortcode) = 'REP_ATVR'
                                OUTER APPLY (SELECT TOP 1 txt.TextValue
                                        FROM rep_Text txt
                                        JOIN gen_Type txtType ON txtType.Id = txt.TypeId AND RTRIM(txtType.Shortcode) = 'TXT_LOCATION'
                                        WHERE txt.EventId = mission.Id AND txt.ParentId IS NULL
                                        ORDER BY txt.Inserted, txt.Id) location
                                OUTER APPLY (SELECT TOP 1 txt.TextValue
                                        FROM rep_Text txt
                                        JOIN gen_Type txtType ON txtType.Id = txt.TypeId AND RTRIM(txtType.Shortcode) = 'TXT_DSCPRT'
                                        WHERE @id IS NOT NULL AND txt.EventId = mission.Id AND txt.ParentId IS NULL
                                        ORDER BY txt.Inserted, txt.Id) description
                                OUTER APPLY (SELECT COUNT(*) CommentCount
                                        FROM rep_Text txt
                                        JOIN gen_Type txtType ON txtType.Id = txt.TypeId AND RTRIM(txtType.Shortcode) = 'TXT_COMMENT'
                                        WHERE txt.EventId = mission.Id AND txt.ParentId IS NULL) comments
                                OUTER APPLY (SELECT AVG(CAST(rating.[Count] AS float)) AverageRating
                                        FROM rep_Count rating
                                        JOIN gen_Type ratingType ON ratingType.Id = rating.TypeId AND RTRIM(ratingType.Shortcode) = 'REP_C_RTNG'
                                        WHERE rating.EventId = mission.Id) ratings
                                WHERE	mission.ParentId IS NULL
                                AND	(@id IS NULL OR mission.Id = @id)";

    private const string UserPhoto = @"OUTER APPLY (SELECT TOP 1 photo.ImageId
                                        FROM upf_Image photo
                                        WHERE photo.UserId = usr.Id AND photo.TypeId = 14 AND photo.Deleted IS NULL
                                        ORDER BY photo.Id DESC) userPhoto";

    private readonly string _connectionString;
    private readonly ILogger<MissionSqlAccess> _log;

    public MissionSqlAccess(DbConnectionInfo connectionInfo, ILogger<MissionSqlAccess> log)
    {
        _connectionString = connectionInfo.ConnectionString;
        _log = log;
    }

    public async Task<IList<Mission>> GetAllAsync()
    {
        var missions = new List<Mission>();
        await ReadAsync(SelectMissions, null, nameof(GetAllAsync), reader => missions.Add(ReadMission(reader)));
        return missions;
    }

    public async Task<Mission?> GetByIdAsync(int id)
    {
        Mission? mission = null;
        await ReadAsync(SelectMissions, id, nameof(GetByIdAsync), reader => mission = ReadMission(reader));
        return mission;
    }

    public async Task<IList<UserBasicEntity>> GetAttendeesAsync(int id)
    {
        const string sql = $@"SELECT	usr.Id 'UserId', usr.Username, userPhoto.ImageId
                                FROM	adm_User usr
                                {UserPhoto}
                                WHERE	EXISTS (SELECT 1 FROM rep_User attendee WHERE attendee.EventId = @id AND attendee.UserId = usr.Id)
                                ORDER BY usr.Id";

        var attendees = new List<UserBasicEntity>();
        await ReadAsync(sql, id, nameof(GetAttendeesAsync), reader => attendees.Add(ReadUser(reader)));
        return attendees;
    }

    public async Task<IList<int>> GetPhotoIdsAsync(int id)
    {
        const string sql = @"SELECT	img.ImageId
                                FROM	rep_Image img
                                JOIN	gen_Image photo ON photo.Id = img.ImageId AND photo.Deleted IS NULL
                                WHERE	img.EventId = @id
                                AND	img.Deleted IS NULL
                                ORDER BY img.Id";

        var ids = new List<int>();
        await ReadAsync(sql, id, nameof(GetPhotoIdsAsync), reader => ids.Add(SqlHelper.GetInt(reader, "ImageId")));
        return ids;
    }

    public async Task<IList<MissionComment>> GetCommentsAsync(int id)
    {
        const string sql = $@"SELECT	txt.Id, txt.TextValue, txt.Inserted, usr.Id 'UserId', usr.Username, userPhoto.ImageId
                                FROM	rep_Text txt
                                JOIN	gen_Type typ ON typ.Id = txt.TypeId AND RTRIM(typ.Shortcode) = 'TXT_COMMENT'
                                JOIN	adm_User usr ON usr.Id = txt.InsertedBy
                                {UserPhoto}
                                WHERE	txt.EventId = @id
                                AND	txt.ParentId IS NULL
                                ORDER BY txt.Inserted, txt.Id";

        var comments = new List<MissionComment>();
        await ReadAsync(sql, id, nameof(GetCommentsAsync), reader => comments.Add(new MissionComment
        {
            ID = SqlHelper.GetInt(reader, "Id"),
            User = ReadUser(reader),
            Text = GetText(reader, "TextValue") ?? string.Empty,
            Date = SqlHelper.GetDateTime(reader, "Inserted")
        }));
        return comments;
    }

    public async Task<IDictionary<int, int>> GetRatingsAsync(int id)
    {
        const string sql = @"SELECT	rating.InsertedBy, rating.[Count] 'Rating'
                                FROM	rep_Count rating
                                JOIN	gen_Type typ ON typ.Id = rating.TypeId AND RTRIM(typ.Shortcode) = 'REP_C_RTNG'
                                WHERE	rating.EventId = @id
                                ORDER BY rating.Inserted, rating.Id";

        var ratings = new Dictionary<int, int>();
        // Oldest first, so each user's first rating is kept, as on the old site.
        await ReadAsync(sql, id, nameof(GetRatingsAsync), reader => ratings.TryAdd(SqlHelper.GetInt(reader, "InsertedBy"), GetRating(reader, "Rating")));
        return ratings;
    }

    private static Mission ReadMission(SqlDataReader reader) => new()
    {
        ID = SqlHelper.GetInt(reader, "Id"),
        Number = SqlHelper.GetInt(reader, "Number"),
        Date = SqlHelper.GetDateTime(reader, "Date"),
        Location = GetText(reader, "Location"),
        Description = GetText(reader, "Description"),
        CommentCount = SqlHelper.GetInt(reader, "CommentCount"),
        AverageRating = GetRating(reader, "AverageRating")
    };

    private static UserBasicEntity ReadUser(SqlDataReader reader) => new()
    {
        ID = SqlHelper.GetInt(reader, "UserId"),
        Username = GetText(reader, "Username"),
        ProfilePhotoId = SqlHelper.GetNullableInt(reader, "ImageId") ?? 0
    };

    private static string? GetText(SqlDataReader reader, string columnName) =>
        reader[columnName] is string text && !string.IsNullOrWhiteSpace(text) ? text.Trim() : null;

    private static int GetRating(SqlDataReader reader, string columnName) =>
        reader[columnName] is DBNull ? 0 : Convert.ToInt32(reader[columnName]);

    private async Task ReadAsync(string sql, int? id, string method, Action<SqlDataReader> read)
    {
        _log.LogInformation("[{Class}.{Method}] ID: {ID}", _class, method, id);
        _log.LogInformation("[{Class}.{Method}] Executing SQL: '{SQL}'", _class, method, sql);

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();

        using var command = new SqlCommand(sql, connection);
        command.Parameters.Add("@id", SqlDbType.Int).Value = (object?)id ?? DBNull.Value;

        using var reader = await command.ExecuteReaderAsync();
        while (await reader.ReadAsync())
            read(reader);
    }
}
