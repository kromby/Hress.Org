using Ez.Hress.MajorEvents.Entities;
using Ez.Hress.MajorEvents.UseCases;
using Ez.Hress.Shared.DataAccess;
using Ez.Hress.Shared.Entities;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Logging;
using System.Data;

namespace Ez.Hress.MajorEvents.DataAccess;

public class HressGameSqlAccess : IHressGameDataAccess
{
    private const string _class = nameof(HressGameSqlAccess);

    private const string GameType = "JOIN gen_Type typ ON typ.Id = game.TypeId AND RTRIM(typ.Shortcode) = 'REP_HRSL'";

    // The old site kept the type code of the challenges in its sidebar settings, not in its code.
    // So the type is taken from Bjórþol (4798), which the old site lists as a challenge.
    private const string IsChallenge = "challenge.ParentId IS NULL AND challenge.TypeId = (SELECT known.TypeId FROM rep_Event known WHERE known.Id = 4798)";

    private readonly string _connectionString;
    private readonly ILogger<HressGameSqlAccess> _log;

    public HressGameSqlAccess(DbConnectionInfo connectionInfo, ILogger<HressGameSqlAccess> log)
    {
        _connectionString = connectionInfo.ConnectionString;
        _log = log;
    }

    public async Task<IList<HressGame>> GetGamesAsync()
    {
        const string sql = $@"SELECT	game.Id, game.Number
                                FROM	rep_Event game
                                {GameType}
                                WHERE	game.ParentId IS NULL";

        var games = new List<HressGame>();
        await ReadAsync(sql, null, nameof(GetGamesAsync), reader => games.Add(new HressGame
        {
            ID = SqlHelper.GetInt(reader, "Id"),
            Number = SqlHelper.GetInt(reader, "Number")
        }));
        return games;
    }

    public async Task<HressGame?> GetGameAsync(int id)
    {
        const string sql = $@"SELECT	game.Id, game.Number, location.TextValue 'Location', weather.TextValue 'Weather',
                                        description.TextValue 'Description', guests.[Count] 'GuestCount'
                                FROM	rep_Event game
                                {GameType}
                                OUTER APPLY (SELECT TOP 1 txt.TextValue
                                        FROM rep_Text txt
                                        JOIN gen_Type txtType ON txtType.Id = txt.TypeId AND RTRIM(txtType.Shortcode) = 'TXT_LOCATION'
                                        WHERE txt.EventId = game.Id AND txt.ParentId IS NULL
                                        ORDER BY txt.Inserted DESC, txt.Id DESC) location
                                OUTER APPLY (SELECT TOP 1 txt.TextValue
                                        FROM rep_Text txt
                                        JOIN gen_Type txtType ON txtType.Id = txt.TypeId AND RTRIM(txtType.Shortcode) = 'TXT_WEATHER'
                                        WHERE txt.EventId = game.Id AND txt.ParentId IS NULL
                                        ORDER BY txt.Inserted DESC, txt.Id DESC) weather
                                OUTER APPLY (SELECT TOP 1 txt.TextValue
                                        FROM rep_Text txt
                                        JOIN gen_Type txtType ON txtType.Id = txt.TypeId AND RTRIM(txtType.Shortcode) = 'TXT_DSCPRT'
                                        WHERE txt.EventId = game.Id AND txt.ParentId IS NULL
                                        ORDER BY txt.Inserted DESC, txt.Id DESC) description
                                OUTER APPLY (SELECT TOP 1 cnt.[Count]
                                        FROM rep_Count cnt
                                        JOIN gen_Type cntType ON cntType.Id = cnt.TypeId AND RTRIM(cntType.Shortcode) = 'REP_C_GST'
                                        WHERE cnt.EventId = game.Id
                                        ORDER BY cnt.Inserted DESC, cnt.Id DESC) guests
                                WHERE	game.ParentId IS NULL
                                AND	game.Id = @id";

        HressGame? game = null;
        await ReadAsync(sql, id, nameof(GetGameAsync), reader => game = new HressGame
        {
            ID = SqlHelper.GetInt(reader, "Id"),
            Number = SqlHelper.GetInt(reader, "Number"),
            Location = GetText(reader, "Location"),
            Weather = GetText(reader, "Weather"),
            Description = GetText(reader, "Description"),
            GuestCount = reader["GuestCount"] is DBNull ? null : Convert.ToInt32(reader["GuestCount"])
        });
        return game;
    }

    public async Task<IList<HressGameAlbum>> GetAlbumsAsync(int gameId)
    {
        // The text is the ID of the album.
        const string sql = @"SELECT	album.Id, album.Name
                                FROM	rep_Text txt
                                JOIN	gen_Type typ ON typ.Id = txt.TypeId AND RTRIM(typ.Shortcode) = 'TXT_ALBUMLINK'
                                JOIN	adm_Component album ON album.Id = TRY_CAST(CAST(txt.TextValue AS nvarchar(20)) AS int)
                                WHERE	txt.EventId = @id
                                AND	txt.ParentId IS NULL
                                AND	album.TypeId = 43
                                AND	album.Deleted IS NULL
                                ORDER BY txt.Inserted, txt.Id";

        var albums = new List<HressGameAlbum>();
        await ReadAsync(sql, gameId, nameof(GetAlbumsAsync), reader => albums.Add(new HressGameAlbum
        {
            ID = SqlHelper.GetInt(reader, "Id"),
            Name = GetText(reader, "Name") ?? string.Empty
        }));
        return albums;
    }

    public async Task<IList<HressGameChallenge>> GetChallengesAsync()
    {
        const string sql = $@"SELECT	challenge.Id, name.TextValue 'Name'
                                FROM	rep_Event challenge
                                OUTER APPLY (SELECT TOP 1 txt.TextValue
                                        FROM rep_Text txt
                                        JOIN gen_Type txtType ON txtType.Id = txt.TypeId AND RTRIM(txtType.Shortcode) = 'TXT_SUBJECT'
                                        WHERE txt.EventId = challenge.Id AND txt.ParentId IS NULL
                                        ORDER BY txt.Inserted, txt.Id) name
                                WHERE	{IsChallenge}";

        var challenges = new List<HressGameChallenge>();
        await ReadAsync(sql, null, nameof(GetChallengesAsync), reader => challenges.Add(new HressGameChallenge
        {
            ID = SqlHelper.GetInt(reader, "Id"),
            Name = GetText(reader, "Name")
        }));
        return challenges;
    }

    public async Task<HressGameChallenge?> GetChallengeAsync(int id)
    {
        const string sql = $@"SELECT	challenge.Id, name.TextValue 'Name', description.TextValue 'Description', rules.TextValue 'Rules'
                                FROM	rep_Event challenge
                                OUTER APPLY (SELECT TOP 1 txt.TextValue
                                        FROM rep_Text txt
                                        JOIN gen_Type txtType ON txtType.Id = txt.TypeId AND RTRIM(txtType.Shortcode) = 'TXT_SUBJECT'
                                        WHERE txt.EventId = challenge.Id AND txt.ParentId IS NULL
                                        ORDER BY txt.Inserted, txt.Id) name
                                OUTER APPLY (SELECT TOP 1 txt.TextValue
                                        FROM rep_Text txt
                                        JOIN gen_Type txtType ON txtType.Id = txt.TypeId AND RTRIM(txtType.Shortcode) = 'TXT_DSCPRT'
                                        WHERE txt.EventId = challenge.Id AND txt.ParentId IS NULL
                                        ORDER BY txt.Inserted DESC, txt.Id DESC) description
                                OUTER APPLY (SELECT TOP 1 txt.TextValue
                                        FROM rep_Text txt
                                        JOIN gen_Type txtType ON txtType.Id = txt.TypeId AND RTRIM(txtType.Shortcode) = 'TXT_RULE'
                                        WHERE txt.EventId = challenge.Id AND txt.ParentId IS NULL
                                        ORDER BY txt.Inserted DESC, txt.Id DESC) rules
                                WHERE	{IsChallenge}
                                AND	challenge.Id = @id";

        HressGameChallenge? challenge = null;
        await ReadAsync(sql, id, nameof(GetChallengeAsync), reader => challenge = new HressGameChallenge
        {
            ID = SqlHelper.GetInt(reader, "Id"),
            Name = GetText(reader, "Name"),
            Description = GetText(reader, "Description"),
            Rules = GetText(reader, "Rules")
        });
        return challenge;
    }

    public async Task<IList<HressGameWinner>> GetWinnersAsync(int challengeId)
    {
        // The group is the Hressleikur where the challenge was held.
        const string sql = @"SELECT	winner.Id, game.Number, winner.[Position], winner.[Value], unit.Name 'Unit',
                                        usr.Id 'UserId', usr.Username
                                FROM	rep_User winner
                                JOIN	rep_Event game ON game.Id = winner.GroupId
                                JOIN	adm_User usr ON usr.Id = winner.UserId
                                LEFT OUTER JOIN	gen_Type unit ON unit.Id = winner.MeasurementTypeId
                                WHERE	winner.EventId = @id
                                ORDER BY winner.GroupId, winner.[Position], winner.Id";

        var winners = new List<HressGameWinner>();
        await ReadAsync(sql, challengeId, nameof(GetWinnersAsync), reader => winners.Add(new HressGameWinner
        {
            ID = SqlHelper.GetInt(reader, "Id"),
            Year = SqlHelper.GetInt(reader, "Number"),
            Position = SqlHelper.GetNullableInt(reader, "Position"),
            User = new UserBasicEntity { ID = SqlHelper.GetInt(reader, "UserId"), Username = GetText(reader, "Username") },
            Value = reader["Value"] is DBNull ? null : Convert.ToDecimal(reader["Value"]),
            Unit = GetText(reader, "Unit")
        }));
        return winners;
    }

    private static string? GetText(SqlDataReader reader, string columnName) =>
        reader[columnName] is string text && !string.IsNullOrWhiteSpace(text) ? text.Trim() : null;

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
