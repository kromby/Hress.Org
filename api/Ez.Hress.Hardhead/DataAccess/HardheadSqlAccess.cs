using Ez.Hress.Hardhead.Entities;
using Ez.Hress.Hardhead.UseCases;
using Ez.Hress.Shared.DataAccess;
using Ez.Hress.Shared.Entities;
using Microsoft.Extensions.Logging;
using System.Data;
using System.Data.SqlClient;
using System.Text;

namespace Ez.Hress.Hardhead.DataAccess;

public class HardheadSqlAccess : IHardheadDataAccess
{
    private readonly ILogger<HardheadSqlAccess> _log;
    private readonly string _connectionString;

    /// <summary>
    /// gen_Type shortcode of the rep_Text row that holds a night's location. The SQL in this class spells
    /// it out as a literal ('REP_T_LOCATION') so no SQL text is built by concatenation; keep them in sync.
    /// </summary>
    public const string LocationTypeCode = "REP_T_LOCATION";

    private const string SQL_GETHARDHEAD = @"
        SELECT	night.Id, night.Number, night.Date, host.UserId, summary.TextValue 'Description', hressUser.Username, 
		        userPhoto.ImageId, COUNT(guest.ID) 'GuestCount', night.ParentId 'YearID', 
		        film.TextValue Movie, actor.TextValue Actor, poster.ImageId poster, 
                imdb.TextValue 'imdb', why.TextValue 'why', youtube.TextValue youtube, 
		        CAST(moviekills.Count as int) moviekills, CAST(hhkills.Count as int) hhkills,
                location.TextValue 'Location'
        FROM    rep_Event night
        JOIN	rep_User host ON host.EventId = night.Id AND host.TypeId = 53
        JOIN	adm_User hressUser ON host.UserId = hressUser.Id
        LEFT OUTER JOIN	rep_User guest ON guest.EventId = night.Id AND guest.UserId != 2646
        LEFT OUTER JOIN	upf_Image userPhoto ON hressUser.Id = userPhoto.UserId AND userPhoto.TypeId = 14
        LEFT OUTER JOIN	rep_Text summary ON summary.EventId = night.Id AND summary.TypeId = 37
        LEFT OUTER JOIN rep_Text film ON film.EventId = night.Id AND film.TypeId = 62
        LEFT OUTER JOIN rep_Text actor ON actor.EventId = night.Id AND actor.TypeId = 63
        LEFT OUTER JOIN rep_Text imdb ON imdb.EventId = night.Id AND imdb.TypeId = 60
        LEFT OUTER JOIN rep_Text why ON why.EventId = night.Id AND why.TypeId = 59
        LEFT OUTER JOIN rep_Image poster ON poster.EventId = night.Id AND poster.TypeId = 14
        LEFT OUTER JOIN rep_Text youtube ON youtube.EventId = night.Id AND youtube.TypeId = 208
        LEFT OUTER JOIN rep_Count moviekills ON moviekills.EventId = night.Id AND moviekills.TypeId = 221
        LEFT OUTER JOIN rep_Count hhkills ON hhkills.EventId = night.Id AND hhkills.TypeId = 222
        LEFT OUTER JOIN gen_Type locationType ON locationType.Shortcode = 'REP_T_LOCATION'
        LEFT OUTER JOIN rep_Text location ON location.EventId = night.Id AND location.TypeId = locationType.Id
        WHERE	night.TypeId = 49 AND {0}
        GROUP BY	night.Id, night.Number, night.Date, host.UserId, summary.TextValue, hressUser.Username, 
			        userPhoto.ImageId, night.ParentId, film.TextValue, actor.TextValue, poster.ImageId, 
			        imdb.TextValue, why.TextValue, youtube.TextValue, moviekills.Count, hhkills.Count, location.TextValue
        ORDER BY night.Date DESC";

    public HardheadSqlAccess(DbConnectionInfo connectionInfo, ILogger<HardheadSqlAccess> log)
    {
        _connectionString = connectionInfo.ConnectionString;
        _log = log;
    }

    public async Task<IList<HardheadNight>> GetHardheads(DateTime fromDate, DateTime toDate)
    {
        _log.LogInformation("[{Class}] Getting hardhead between dates '{From}' and '{To}'.", nameof(HardheadSqlAccess), fromDate, toDate);
        var sql = string.Format(SQL_GETHARDHEAD, "night.Date > @dateFrom AND night.Date <= @dateTo");
        _log.LogInformation("[{Class}] SQL '{SQL}'.", nameof(HardheadSqlAccess), sql);

        IList<HardheadNight> list = new List<HardheadNight>();
        using (var connection = new SqlConnection(_connectionString))
        {
            await connection.OpenAsync();

            using var command = new SqlCommand(sql, connection);
            command.Parameters.Add(new SqlParameter("typeId", 49));
            command.Parameters.Add(new SqlParameter("dateFrom", fromDate));
            command.Parameters.Add(new SqlParameter("dateTo", toDate));

            var reader = await command.ExecuteReaderAsync();
            ParseHardhead(list, reader);
        }
        return list;
    }

    public async Task<IList<HardheadNight>> GetHardheads(int parentID)
    {
        var sql = string.Format(SQL_GETHARDHEAD, "night.ParentId = @parentID");

        IList<HardheadNight> list = new List<HardheadNight>();
        using (var connection = new SqlConnection(_connectionString))
        {
            await connection.OpenAsync();

            using var command = new SqlCommand(sql, connection);
            command.Parameters.Add(new SqlParameter("typeId", 49));
            command.Parameters.Add(new SqlParameter("parentID", parentID));

            var reader = await command.ExecuteReaderAsync();
            ParseHardhead(list, reader);
        }
        return list;
    }

    public async Task<IList<HardheadNight>> GetHardheadsByMovieFilterAsync(string nameAndActorFilter)
    {
        var sql = string.Format(SQL_GETHARDHEAD, "(film.TextValue LIKE @filter OR actor.TextValue LIKE @filter)");
        _log.LogInformation("SQL: {SQL}", sql);

        IList<HardheadNight> list = new List<HardheadNight>();
        using (var connection = new SqlConnection(_connectionString))
        {
            await connection.OpenAsync();

            using var command = new SqlCommand(sql, connection);
            command.Parameters.Add(new SqlParameter("filter", string.Format("%{0}%", nameAndActorFilter)));

            var reader = await command.ExecuteReaderAsync();
            ParseHardhead(list, reader);
        }
        return list;
    }

    private static void ParseHardhead(IList<HardheadNight> list, SqlDataReader reader)
    {
        while (reader.Read())
        {
            var hardhead = new HardheadNight(Convert.ToInt32(reader["Id"]),
                Convert.ToInt32(reader["Number"]),
                new UserBasicEntity()
                {
                    ID = reader.GetInt32(reader.GetOrdinal("UserId")),
                    Username = reader.GetString(reader.GetOrdinal("Username"))
                })
            {
                Date = Convert.ToDateTime(reader["Date"]),
                Description = reader["Description"] != DBNull.Value ? reader.GetString(reader.GetOrdinal("Description")) : null,
                GuestCount = reader.GetInt32(reader.GetOrdinal("GuestCount")),
                Location = reader.IsDBNull(reader.GetOrdinal("Location")) ? null : reader.GetString(reader.GetOrdinal("Location")),
            };

            if (!reader.IsDBNull(reader.GetOrdinal("ImageId")))
                hardhead.Host.ProfilePhotoId = reader.GetInt32(reader.GetOrdinal("ImageId"));

            if (!reader.IsDBNull(reader.GetOrdinal("YearID")))
                hardhead.YearID = reader.GetInt32(reader.GetOrdinal("YearID"));

            if(!reader.IsDBNull(reader.GetOrdinal("Movie")))
            {
                hardhead.Movie = ParseMovie(reader);
            }

            list.Add(hardhead);
        }
    }

    private static Movie ParseMovie(SqlDataReader reader)
    {
        return new Movie()
        {
            ID = reader.GetInt32(reader.GetOrdinal("ID")),
            Name = reader.GetString(reader.GetOrdinal("Movie")),
            Actor = reader.GetString(reader.GetOrdinal("Actor")),
            ImdbUrl = reader[reader.GetOrdinal("imdb")].ToString(),
            YoutubeUrl = reader[reader.GetOrdinal("youtube")].ToString(),
            Reason = reader[reader.GetOrdinal("why")].ToString(),
            PosterPhotoID = SqlHelper.GetNullableInt(reader, "poster"),
            MovieKillCount = SqlHelper.GetNullableInt(reader, "moviekills"),
            HardheadKillCount = SqlHelper.GetNullableInt(reader, "hhkills")
        };
    }

    public async Task<IList<HardheadUser>> GetHardheadUsers(int yearID)
    {
        var sql = @"SELECT	usr.Id, usr.Username, usr.Inserted, uimg.ImageId, COUNT(usr.Id) attended
                        FROM rep_Event hh
                        JOIN    rep_User hhUsr ON hh.Id = hhUsr.EventId
                        JOIN adm_User usr ON hhUsr.UserId = usr.Id
                        LEFT JOIN   upf_Image uimg ON usr.Id = uimg.UserId AND uimg.TypeId = 14
                        WHERE hh.TypeId = 49
                            AND hh.ParentId = @yearID
                        GROUP BY usr.Id, usr.Username, usr.Inserted, uimg.ImageId
                        ORDER BY usr.Username";

        _log.LogInformation("[{Class}] userID: {yearID}", nameof(GetHardheadUsers), yearID);
        _log.LogInformation("[{Class}] Executing SQL: '{SQL}'", nameof(GetHardheadUsers), sql);

        var userList = new List<HardheadUser>();

        using (var connection = new SqlConnection(_connectionString))
        {
            connection.Open();

            using var command = new SqlCommand(sql, connection);
            command.Parameters.AddWithValue("yearID", yearID);

            var reader = await command.ExecuteReaderAsync();
            while (reader.Read())
            {
                var user = new HardheadUser()
                {
                    ID = reader.GetInt32(reader.GetOrdinal("Id")),
                    Name = reader.GetString(reader.GetOrdinal("Username")),
                    Username = reader.GetString(reader.GetOrdinal("Username")),
                    Inserted = reader.GetDateTime(reader.GetOrdinal("Inserted")),
                    Attended = reader.GetInt32(reader.GetOrdinal("attended"))
                };

                if (!reader.IsDBNull(reader.GetOrdinal("ImageId")))
                {
                    user.ProfilePhotoId = reader.GetInt32(reader.GetOrdinal("ImageId"));
                }

                userList.Add(user);
            }
        }

        return userList;
    }

    public async Task<IList<HardheadNight>> GetHardheads(IList<HardheadNight> idNights)
    {
        var sql = string.Format(SQL_GETHARDHEAD, "night.Id IN ({0})");

        var list = new List<HardheadNight>();
        using (var connection = new SqlConnection(_connectionString))
        {
            connection.Open();
            using var command = new SqlCommand(sql, connection);

            var sb = new StringBuilder();
            int i = 0;
            foreach (var idNight in idNights)
            {
                var param = string.Format("@id{0}", i++);
                sb.Append(param);
                sb.Append(", ");
                command.Parameters.AddWithValue(param, idNight.ID);
            }

            command.CommandText = string.Format(sql, sb.ToString().Trim(new [] { ' ', ',' }));

            var reader = await command.ExecuteReaderAsync();
            ParseHardhead(list, reader);
        }
        return list;
    }

    public async Task<IList<HardheadNight>> GetHardheadIDs(int userID, UserType? type)
    {
        //var sql = @"SELECT	hardhead.EventId
        //            FROM	rep_User hardhead
        //            JOIN	rep_Event night ON night.TypeId = 49 AND night.Id = hardhead.EventId
        //            WHERE	hardhead.UserId = @userID";

        var sql = @"SELECT	hh.Id, hh.Number, hh.Date, usr.UserId
                        FROM	rep_Event hh
                        LEFT OUTER JOIN	rep_User usr ON hh.Id = usr.EventId AND usr.UserId = @userID
                        WHERE	hh.TypeId = 49 AND hh.ParentId IS NOT NULL";

        if (type == UserType.guest)
        {
            sql += " AND usr.TypeId = 52 ORDER BY hh.Number";
        }
        else if (type == UserType.host)
        {
            sql += " AND usr.TypeId = 53 ORDER BY hh.Number";
        }

        var list = new List<HardheadNight>();
        using (var connection = new SqlConnection(_connectionString))
        {
            connection.Open();

            using var command = new SqlCommand(sql, connection);
            command.Parameters.Add(new SqlParameter("userID", userID));

            var reader = await command.ExecuteReaderAsync();
            while (reader.Read())
            {
                var nightUserID = SqlHelper.GetNullableInt(reader, "UserId");
                HardheadNight night = new(SqlHelper.GetInt(reader, "Id"), SqlHelper.GetInt(reader, "Number"), new() { ID = nightUserID ?? 0 })
                {
                    Date = SqlHelper.GetDateTime(reader, "Date"),
                };
                list.Add(night);
            }
        }
        return list;
    }

    public async Task<HardheadNight> GetHardhead(int id)
    {
        var sql = string.Format(SQL_GETHARDHEAD, "night.Id = @ID");

        var list = new List<HardheadNight>();
        using (var connection = new SqlConnection(_connectionString))
        {
            connection.Open();

            using var command = new SqlCommand(sql, connection);
            command.Parameters.Add(new SqlParameter("typeId", 49));
            command.Parameters.Add(new SqlParameter("ID", id));

            var reader = await command.ExecuteReaderAsync();
            ParseHardhead(list, reader);
        }
        return list.Count == 1 ? list.First() : new HardheadNight(0, 0, new UserBasicEntity());
    }

    public async Task<bool> AlterHardhead(HardheadNight hardhead)
    {
        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();

        using var command = new SqlCommand("UpdateHardhead", connection) { CommandType = CommandType.StoredProcedure };
        command.Parameters.AddWithValue("hhID", hardhead.ID);
        command.Parameters.AddWithValue("hhDate", hardhead.Date);
        command.Parameters.AddWithValue("Description", hardhead.Description ?? string.Empty);
        command.Parameters.AddWithValue("updatedDate", hardhead.Updated);
        command.Parameters.AddWithValue("updatedBy", hardhead.UpdatedBy);

        var affected = await command.ExecuteNonQueryAsync();

        if (affected == 1)
            return true;

        return false;
    }

    public async Task SaveLocation(int hardheadID, string location, int userID, DateTime changeDate)
    {
        _log.LogInformation("[{Class}.{Method}] Saving location of hardhead '{ID}'.", nameof(HardheadSqlAccess), nameof(SaveLocation), hardheadID);
        // Empty clears the location. The type row must exist to save one; see LocationTypeCode.
        const string sql = @"
            DECLARE @typeId int = (SELECT Id FROM gen_Type WHERE Shortcode = @typeCode AND Deleted IS NULL);
            IF @typeId IS NULL
            BEGIN
                IF @location <> ''
                BEGIN
                    ;THROW 50000, 'gen_Type with Shortcode REP_T_LOCATION is missing.', 1;
                END;
                RETURN;
            END
            IF @location = ''
                DELETE FROM rep_Text WHERE EventId = @hardheadID AND TypeId = @typeId;
            ELSE
            BEGIN
                UPDATE rep_Text SET TextValue = @location, Updated = @changeDate, UpdatedBy = @userID
                WHERE EventId = @hardheadID AND TypeId = @typeId;
                IF @@ROWCOUNT = 0
                    INSERT INTO rep_Text (EventId, TypeId, TextValue, Inserted, InsertedBy)
                    VALUES (@hardheadID, @typeId, @location, @changeDate, @userID);
            END";

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();

        using var command = new SqlCommand(sql, connection);
        command.Parameters.Add(new SqlParameter("typeCode", LocationTypeCode));
        command.Parameters.Add(new SqlParameter("hardheadID", hardheadID));
        command.Parameters.Add(new SqlParameter("location", location));
        command.Parameters.Add(new SqlParameter("userID", userID));
        command.Parameters.Add(new SqlParameter("changeDate", changeDate));
        await command.ExecuteNonQueryAsync();
    }

    public async Task<bool> CreateHardhead(int hostID, DateTime nextDate, int currentUserID, DateTime changeDate)
    {
        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();

        using var command = new SqlCommand("CreateHardhead", connection) { CommandType = CommandType.StoredProcedure };
        command.Parameters.AddWithValue("hostID", hostID);
        command.Parameters.AddWithValue("hhDate", nextDate);
        command.Parameters.AddWithValue("createdDate", changeDate);
        command.Parameters.AddWithValue("createdBy", currentUserID);

        var affected = await command.ExecuteNonQueryAsync();

        if (affected == 1)
            return true;

        return false;
    }

    public Task<IList<ComponentEntity>> GetActions(int hardheadID)
    {
        IList<ComponentEntity> list = new List<ComponentEntity>
        {
            new()
            {
                ID = 9000,
                Name = "Breyta",
                Description = "Settu inn nýjar upplýsingar um harðhausakvöldið",
                Link = new HrefEntity() { ID = 9000, Href = string.Format("/hardhead/{0}/edit", hardheadID) }
            }
        };
        return Task.Run(() => list);
    }

    public async Task<IList<UserBasicEntity>> GetGuests(int hardheadID)
    {
        var sql = @"SELECT	guest.UserId, hressUser.Username, userPhoto.ImageId
                        FROM	rep_User guest
                        JOIN	adm_User hressUser ON guest.UserId = hressUser.Id
                        LEFT OUTER JOIN	upf_Image userPhoto ON hressUser.Id = userPhoto.UserId AND userPhoto.TypeId = 14
                        WHERE   guest.EventId = @id
                            AND guest.TypeId = 52
                        ORDER BY hressUser.Username";

        var list = new List<UserBasicEntity>();

        using (var connection = new SqlConnection(_connectionString))
        {
            await connection.OpenAsync();

            using var command = new SqlCommand(sql, connection);
            command.Parameters.Add(new SqlParameter("id", hardheadID));

            using var reader = await command.ExecuteReaderAsync();
            while (reader.Read())
            {
                var href = new UserBasicEntity()
                {
                    ID = SqlHelper.GetInt(reader, "UserId"),
                    Username = reader.GetString(reader.GetOrdinal("Username")),
                };

                if (!reader.IsDBNull(reader.GetOrdinal("ImageId")))
                    href.ProfilePhotoId = SqlHelper.GetInt(reader, "ImageId");

                list.Add(href);
            }
        }

        return list;
    }

    private const int SqlInBatchSize = 500;

    public async Task<IDictionary<int, IList<UserBasicEntity>>> GetGuestsForHardheads(IList<int> hardheadIDs)
    {
        var result = new Dictionary<int, IList<UserBasicEntity>>();
        if (hardheadIDs == null || hardheadIDs.Count == 0)
            return result;

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();

        foreach (var batch in hardheadIDs.Distinct().Chunk(SqlInBatchSize))
        {
            using var command = new SqlCommand { Connection = connection };
            var paramNames = new List<string>(batch.Length);
            for (int i = 0; i < batch.Length; i++)
            {
                var param = $"@id{i}";
                paramNames.Add(param);
                command.Parameters.AddWithValue(param, batch[i]);
            }

            command.CommandText = $@"SELECT	guest.EventId, guest.UserId, hressUser.Username, userPhoto.ImageId
                        FROM	rep_User guest
                        JOIN	adm_User hressUser ON guest.UserId = hressUser.Id
                        LEFT OUTER JOIN	upf_Image userPhoto ON hressUser.Id = userPhoto.UserId AND userPhoto.TypeId = 14
                        WHERE   guest.EventId IN ({string.Join(", ", paramNames)})
                            AND guest.TypeId = 52
                        ORDER BY hressUser.Username";

            using var reader = await command.ExecuteReaderAsync();
            while (await reader.ReadAsync())
            {
                var eventId = SqlHelper.GetInt(reader, "EventId");
                var guest = new UserBasicEntity()
                {
                    ID = SqlHelper.GetInt(reader, "UserId"),
                    Username = reader.GetString(reader.GetOrdinal("Username")),
                };

                if (!reader.IsDBNull(reader.GetOrdinal("ImageId")))
                    guest.ProfilePhotoId = SqlHelper.GetInt(reader, "ImageId");

                if (!result.TryGetValue(eventId, out var guests))
                {
                    guests = new List<UserBasicEntity>();
                    result[eventId] = guests;
                }
                guests.Add(guest);
            }
        }

        return result;
    }

    public async Task<int> AddGuest(int hardheadID, int guestID, int userID, DateTime actionDate)
    {
        var sql = @"INSERT INTO [dbo].[rep_User] ([EventId],[TypeId],[UserId],[Inserted],[InsertedBy])
                        VALUES (@hardheadID, 52, @guestID, @insertedDate, @userID)";

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();

        using var command = new SqlCommand(sql, connection);
        command.Parameters.Add(new SqlParameter("hardheadID", hardheadID));
        command.Parameters.Add(new SqlParameter("guestID", guestID));
        command.Parameters.Add(new SqlParameter("insertedDate", actionDate));
        command.Parameters.Add(new SqlParameter("userID", userID));

        return await command.ExecuteNonQueryAsync();
    }

    public async Task<int> RemoveGuest(int hardheadID, int guestID)
    {
        var sql = @"DELETE FROM [dbo].[rep_User]
                        WHERE TypeId = 52 AND eventID = @hardheadID AND userID = @guestID";

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();

        using var command = new SqlCommand(sql, connection);
        command.Parameters.Add(new SqlParameter("hardheadID", hardheadID));
        command.Parameters.Add(new SqlParameter("guestID", guestID));

        return await command.ExecuteNonQueryAsync();
    }

    public async Task<IList<YearEntity>> GetYears()
    {
        var sql = @"SELECT	
                hhYear.Id, 
                hhYear.Number, 
                bestMovie.Text, 
                img.ImageId, 
                COUNT(guests.Id) AS GuestCount, 
                hhOfYear.UserId, 
                hhOfYear.Username, 
                hhOfYear.UserImageID
            FROM	rep_Event hhYear
            JOIN    rep_User guests ON guests.GroupId = hhYear.Id AND guests.TypeId IN(52, 53)
            LEFT OUTER JOIN rep_User bestMovie ON bestMovie.GroupId = hhYear.Id AND bestMovie.EventId = 361 AND bestMovie.Position = 1
            LEFT OUTER JOIN (
                SELECT	night.ParentId, night.Id, film.TextValue 'movie', film.TypeId
                FROM	rep_Event night
                JOIN	rep_Text film ON film.EventId = night.Id AND film.TypeId = 62
                WHERE	night.TypeId = 49
            ) movieT ON bestMovie.Text = movieT.movie AND hhYear.Id = movieT.ParentId
            LEFT OUTER JOIN rep_Image img ON movieT.Id = img.EventId
            LEFT OUTER JOIN (
                SELECT	hhYear.Id, hhOfYear.UserId, usr.Username, userPhoto.ImageId 'UserImageID'
                FROM	rep_Event hhYear
                JOIN	rep_User hhOfYear ON hhYear.Id = hhOfYear.GroupId AND hhOfYear.EventId = 364 AND hhOfYear.Position = 1
                JOIN	adm_User usr ON hhOfYear.UserId = usr.Id
                LEFT OUTER JOIN	upf_Image userPhoto ON usr.Id = userPhoto.UserId AND userPhoto.TypeId = 14
            ) hhOfYear ON hhOfYear.Id = hhYear.Id
            WHERE hhYear.TypeId = 49 AND hhYear.ParentId IS NULL
            GROUP BY hhYear.Id, hhYear.Number, bestMovie.Text, img.ImageId, img.Id, movieT.Id, 
                     hhOfYear.UserId, hhOfYear.Username, hhOfYear.UserImageID
            ORDER BY hhYear.Id DESC";

        _log.LogInformation("[{Class}] Getting all Hardhead years", nameof(HardheadSqlAccess));
        _log.LogInformation("[{Class}] Executing SQL: '{SQL}'", nameof(HardheadSqlAccess), sql);

        var list = new List<YearEntity>();
        using (var connection = new SqlConnection(_connectionString))
        {
            await connection.OpenAsync();

            using var command = new SqlCommand(sql, connection);
            using var reader = await command.ExecuteReaderAsync();
            while (reader.Read())
            {
                var entity = new YearEntity()
                {
                    ID = reader.GetInt32(reader.GetOrdinal("Id")),
                    Name = reader.GetInt32(reader.GetOrdinal("Number")).ToString(),
                    GuestCount = reader.GetInt32(reader.GetOrdinal("GuestCount")),
                };

                if (!reader.IsDBNull(reader.GetOrdinal("Text")))
                    entity.Description = reader.GetString(reader.GetOrdinal("Text"));

                if (!reader.IsDBNull(reader.GetOrdinal("ImageId")))
                    entity.PhotoID = reader.GetInt32(reader.GetOrdinal("ImageId"));

                if(!reader.IsDBNull(reader.GetOrdinal("UserId")))
                {
                    entity.Hardhead = new UserBasicEntity()
                    {
                        ID = reader.GetInt32(reader.GetOrdinal("UserID")),
                        Username = reader.GetString(reader.GetOrdinal("Username"))
                    };

                    if (!reader.IsDBNull(reader.GetOrdinal("UserImageID")))
                        entity.Hardhead.ProfilePhotoId = reader.GetInt32(reader.GetOrdinal("UserImageID"));
                }

                list.Add(entity);
            }
        }
        return list;
    }

    public async Task<IList<HardheadUserEntity>> GetUsersByYear(int yearId)
    {
        var sql = @"SELECT	usr.Id, usr.Username, usr.Inserted, uimg.ImageId, COUNT(usr.Id) attended
                        FROM rep_Event hh
                        JOIN    rep_User hhUsr ON hh.Id = hhUsr.EventId
                        JOIN adm_User usr ON hhUsr.UserId = usr.Id
                        LEFT JOIN   upf_Image uimg ON usr.Id = uimg.UserId AND uimg.TypeId = 14
                        WHERE hh.TypeId = 49
                            AND hh.ParentId = @yearID
                        GROUP BY usr.Id, usr.Username, usr.Inserted, uimg.ImageId
                        ORDER BY usr.Username";

        _log.LogInformation("[{Class}] Getting users for year: {yearId}", nameof(HardheadSqlAccess), yearId);
        _log.LogInformation("[{Class}] Executing SQL: '{SQL}'", nameof(HardheadSqlAccess), sql);

        var list = new List<HardheadUserEntity>();
        using (var connection = new SqlConnection(_connectionString))
        {
            await connection.OpenAsync();

            using var command = new SqlCommand(sql, connection);
            command.Parameters.AddWithValue("yearID", yearId);

            using var reader = await command.ExecuteReaderAsync();
            while (await reader.ReadAsync())
            {
                var user = new HardheadUserEntity()
                {
                    ID = reader.GetInt32(reader.GetOrdinal("Id")),
                    Username = reader.GetString(reader.GetOrdinal("Username")),
                    Inserted = reader.GetDateTime(reader.GetOrdinal("Inserted")),
                    Attended = reader.GetInt32(reader.GetOrdinal("attended"))
                };

                if (!reader.IsDBNull(reader.GetOrdinal("ImageId")))
                {
                    user.ProfilePhotoId = reader.GetInt32(reader.GetOrdinal("ImageId"));
                }

                list.Add(user);
            }
        }

        return list;
    }

    public async Task<IDictionary<string, int>> GetMyRatingAsync(int id, int userId)
    {
        var list = new Dictionary<string, int>();
        var sql = @"SELECT	t.Shortcode, rating.Count
                        FROM	rep_Count rating
                        JOIN	gen_Type t ON rating.TypeId = t.Id
                        WHERE	rating.EventId = @id
                            AND rating.InsertedBy = @userId";

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();

        using var command = new SqlCommand(sql, connection);
        command.Parameters.Add(new SqlParameter("id", id));
        command.Parameters.Add(new SqlParameter("userId", userId));

        var reader = await command.ExecuteReaderAsync();
        while (await reader.ReadAsync())
        {
            var code = reader.GetString(reader.GetOrdinal("Shortcode"));
            var myRating = Convert.ToInt32(reader.GetDecimal(reader.GetOrdinal("Count")));

            list.Add(code, myRating);
        }

        return list;
    }

    public async Task<IDictionary<int, IDictionary<string, int>>> GetMyRatingsForHardheadsAsync(IList<int> hardheadIDs, int userId)
    {
        var result = new Dictionary<int, IDictionary<string, int>>();
        if (hardheadIDs == null || hardheadIDs.Count == 0)
            return result;

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();

        foreach (var batch in hardheadIDs.Distinct().Chunk(SqlInBatchSize))
        {
            using var command = new SqlCommand { Connection = connection };
            var paramNames = new List<string>(batch.Length);
            for (int i = 0; i < batch.Length; i++)
            {
                var param = $"@id{i}";
                paramNames.Add(param);
                command.Parameters.AddWithValue(param, batch[i]);
            }
            command.Parameters.Add(new SqlParameter("userId", userId));

            command.CommandText = $@"SELECT	rating.EventId, t.Shortcode, rating.Count
                        FROM	rep_Count rating
                        JOIN	gen_Type t ON rating.TypeId = t.Id
                        WHERE	rating.EventId IN ({string.Join(", ", paramNames)})
                            AND rating.InsertedBy = @userId";

            using var reader = await command.ExecuteReaderAsync();
            while (await reader.ReadAsync())
            {
                var eventId = SqlHelper.GetInt(reader, "EventId");
                var code = reader.GetString(reader.GetOrdinal("Shortcode"));
                var myRating = Convert.ToInt32(reader.GetDecimal(reader.GetOrdinal("Count")));

                if (!result.TryGetValue(eventId, out var ratings))
                {
                    ratings = new Dictionary<string, int>();
                    result[eventId] = ratings;
                }
                ratings[code] = myRating;
            }
        }

        return result;
    }

    public async Task<IDictionary<string, RatingInfo>> GetAverageRatingAsync(int Id)
    {
        var sql = @"SELECT	rating.TypeId, t.Shortcode, t.Name, rating.AvgRating, rating.NrOfRatings
                        FROM
                        (
	                        SELECT	AVG(night.Count) 'AvgRating', COUNT(night.ID) 'NrOfRatings', night.TypeId 'TypeId'
	                        FROM	rep_Count night
	                        WHERE	night.EventId = @id
	                        GROUP BY night.TypeId
                        ) rating
                        JOIN	gen_Type t ON rating.TypeId = t.Id";

        var list = new Dictionary<string, RatingInfo>();

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();

        using var command = new SqlCommand(sql, connection);
        command.Parameters.Add(new SqlParameter("id", Id));

        var reader = await command.ExecuteReaderAsync();
        while (await reader.ReadAsync())
        {
            var name = reader.GetString(reader.GetOrdinal("name"));
            var code = reader.GetString(reader.GetOrdinal("Shortcode"));

            var entity = new RatingInfo(name, code)
            {
                AverageRating = reader.GetDecimal(reader.GetOrdinal("AvgRating")),
                NumberOfRatings = reader.GetInt32(reader.GetOrdinal("NrOfRatings"))
            };
            list.Add(code, entity);
        }

        return list;
    }

    public async Task<IDictionary<int, IDictionary<string, RatingInfo>>> GetAverageRatingsForHardheadsAsync(IList<int> hardheadIDs)
    {
        var result = new Dictionary<int, IDictionary<string, RatingInfo>>();
        if (hardheadIDs == null || hardheadIDs.Count == 0)
            return result;

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();

        foreach (var batch in hardheadIDs.Distinct().Chunk(SqlInBatchSize))
        {
            using var command = new SqlCommand { Connection = connection };
            var paramNames = new List<string>(batch.Length);
            for (int i = 0; i < batch.Length; i++)
            {
                var param = $"@id{i}";
                paramNames.Add(param);
                command.Parameters.AddWithValue(param, batch[i]);
            }

            command.CommandText = $@"SELECT	rating.EventId, rating.TypeId, t.Shortcode, t.Name, rating.AvgRating, rating.NrOfRatings
                        FROM
                        (
                            SELECT	night.EventId, AVG(night.Count) 'AvgRating', COUNT(night.ID) 'NrOfRatings', night.TypeId 'TypeId'
                            FROM	rep_Count night
                            WHERE	night.EventId IN ({string.Join(", ", paramNames)})
                            GROUP BY night.EventId, night.TypeId
                        ) rating
                        JOIN	gen_Type t ON rating.TypeId = t.Id";

            using var reader = await command.ExecuteReaderAsync();
            while (await reader.ReadAsync())
            {
                var eventId = SqlHelper.GetInt(reader, "EventId");
                var name = reader.GetString(reader.GetOrdinal("Name"));
                var code = reader.GetString(reader.GetOrdinal("Shortcode"));

                var entity = new RatingInfo(name, code)
                {
                    AverageRating = reader.GetDecimal(reader.GetOrdinal("AvgRating")),
                    NumberOfRatings = reader.GetInt32(reader.GetOrdinal("NrOfRatings"))
                };

                if (!result.TryGetValue(eventId, out var ratings))
                {
                    ratings = new Dictionary<string, RatingInfo>();
                    result[eventId] = ratings;
                }
                ratings[code] = entity;
            }
        }

        return result;
    }

    public async Task<int> InsertRatingAsync(int eventId, int userId, string typeCode, int rating)
    {
        var sql = @"INSERT INTO [dbo].[rep_Count] ([EventId],[TypeId],[Count],[Inserted],[InsertedBy])
                    VALUES (@hardheadID, (SELECT t.ID FROM gen_Type t WHERE t.Shortcode = @ratingCode), @rating, GETDATE(), @userId)";

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();

        using var command = new SqlCommand(sql, connection);
        command.Parameters.Add(new SqlParameter("hardheadID", eventId));
        command.Parameters.Add(new SqlParameter("userId", userId));
        command.Parameters.Add(new SqlParameter("ratingCode", typeCode));
        command.Parameters.Add(new SqlParameter("rating", rating));

        return await command.ExecuteNonQueryAsync();
    }

    public async Task<int> UpdateRatingAsync(int eventId, int userId, string typeCode, int rating)
    {
        var sql = @"UPDATE [dbo].[rep_Count]
                       SET [Count] = @rating,
                           [Updated] = GETDATE(),
                           [UpdatedBy] = @userId
                     WHERE EventId = @eventId
                       AND InsertedBy = @userId
                       AND TypeId = (SELECT t.ID FROM gen_Type t WHERE t.Shortcode = @ratingCode)";

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();

        using var command = new SqlCommand(sql, connection);
        command.Parameters.Add(new SqlParameter("eventId", eventId));
        command.Parameters.Add(new SqlParameter("userId", userId));
        command.Parameters.Add(new SqlParameter("ratingCode", typeCode));
        command.Parameters.Add(new SqlParameter("rating", rating));

        return await command.ExecuteNonQueryAsync();
    }
}
