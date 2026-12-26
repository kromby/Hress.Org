using Ez.Hress.Shared.DataAccess;
using Ez.Hress.Shared.Entities;
using Ez.Hress.UserProfile.Entities;
using Ez.Hress.UserProfile.UseCases;
using Microsoft.Extensions.Logging;
using Microsoft.Data.SqlClient;

namespace Ez.Hress.UserProfile.DataAccess;

public class UserProfileSqlDataAccess : IUserProfileDataAccess
{
    private readonly ILogger<UserProfileSqlDataAccess> _log;
    private readonly string _connectionString;
    private readonly string _class;

    public UserProfileSqlDataAccess(DbConnectionInfo connectionInfo, ILogger<UserProfileSqlDataAccess> log)
    {
        _connectionString = connectionInfo.ConnectionString;
        _log = log;
        _class = nameof(UserProfileSqlDataAccess);
    }

    public async Task<UserBasicEntity?> GetUser(int userID)
    {
        const string sql = @"SELECT	usr.Id, usr.Username, usr.Inserted, img.ImageID, tName.TextValue 'Name'
                                FROM	adm_User usr
                                LEFT OUTER JOIN	upf_Image img ON img.UserID = usr.ID AND img.TypeId = 14 AND img.Deleted IS NULL
                                LEFT OUTER JOIN upf_Text tName ON tName.UserId = usr.ID AND tName.TypeId = 83 AND tName.Deleted IS NULL
                                WHERE	usr.Id = @userID
                                AND	usr.Deleted IS NULL";

        _log.LogInformation("[{Class}.{Method}] userID: {userID}", _class, nameof(GetUser), userID);
        _log.LogInformation("[{Class}.{Method}] Executing SQL: '{SQL}'", _class, nameof(GetUser), sql);

        UserBasicEntity user = new();
        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();

        using var command = new SqlCommand(sql, connection);
        command.Parameters.AddWithValue("userID", userID);

        using var reader = await command.ExecuteReaderAsync();
        if (await reader.ReadAsync())
        {
            user.ID = SqlHelper.GetInt(reader, "ID");
            user.Username = reader.GetString(reader.GetOrdinal("Username"));
            user.ProfilePhotoId = SqlHelper.GetInt(reader, "ImageID");
            user.Inserted = SqlHelper.GetDateTime(reader, "Inserted");
            // Without a name, the entity uses the username.
            if (!reader.IsDBNull(reader.GetOrdinal("Name")))
                user.Name = reader.GetString(reader.GetOrdinal("Name"));
            return user;
        }
        return null;
    }

    public async Task<IDictionary<int, DateOnly>> GetBirthdays()
    {
        const string sql = @"SELECT	dt.UserId, dt.DateTimeValue
                                FROM	upf_DateTime dt
                                JOIN	gen_Type typ ON typ.Id = dt.TypeId AND RTRIM(typ.Shortcode) = 'DATE_BIRTHDAY'
                                JOIN	adm_User usr ON usr.Id = dt.UserId AND usr.Deleted IS NULL
                                WHERE	dt.Deleted IS NULL
                                AND	dt.DateTimeValue IS NOT NULL
                                ORDER BY dt.Id";

        _log.LogInformation("[{Class}.{Method}] Executing SQL: '{SQL}'", _class, nameof(GetBirthdays), sql);

        var birthdays = new Dictionary<int, DateOnly>();
        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();

        using var command = new SqlCommand(sql, connection);
        using var reader = await command.ExecuteReaderAsync();
        while (await reader.ReadAsync())
        {
            // Ordered by ID, so the latest row wins.
            birthdays[SqlHelper.GetInt(reader, "UserId")] = DateOnly.FromDateTime(SqlHelper.GetDateTime(reader, "DateTimeValue"));
        }

        return birthdays;
    }

    public async Task<IDictionary<string, string>> GetTexts(int userID)
    {
        const string sql = @"SELECT	RTRIM(typ.Shortcode) 'Code', txt.TextValue
                                FROM	upf_Text txt
                                JOIN	gen_Type typ ON typ.Id = txt.TypeId
                                WHERE	txt.UserId = @userID
                                AND	txt.Deleted IS NULL
                                AND	txt.TextValue IS NOT NULL
                                AND	typ.Shortcode IS NOT NULL
                                ORDER BY txt.Id";

        var texts = new Dictionary<string, string>();
        // Ordered by ID, so the latest row of each type wins.
        await ReadForUserAsync(sql, userID, nameof(GetTexts), reader =>
            texts[reader.GetString(reader.GetOrdinal("Code"))] = reader.GetString(reader.GetOrdinal("TextValue")));
        return texts;
    }

    public async Task<IList<Contact>> GetContacts(int userID)
    {
        const string sql = @"SELECT	typ.Name, com.CommunicationValue
                                FROM	upf_Communication com
                                JOIN	gen_Type typ ON typ.Id = com.TypeId
                                WHERE	com.UserId = @userID
                                AND	com.Deleted IS NULL
                                AND	LTRIM(RTRIM(com.CommunicationValue)) <> ''
                                ORDER BY com.Id";

        var contacts = new List<Contact>();
        await ReadForUserAsync(sql, userID, nameof(GetContacts), reader =>
            contacts.Add(new Contact(reader.GetString(reader.GetOrdinal("Name")).Trim(), reader.GetString(reader.GetOrdinal("CommunicationValue")).Trim())));
        return contacts;
    }

    public async Task<IList<int>> GetPhotoIds(int userID)
    {
        const string sql = @"SELECT	img.ImageId
                                FROM	upf_Image img
                                WHERE	img.UserId = @userID
                                AND	img.Deleted IS NULL
                                AND	img.ImageId IS NOT NULL
                                ORDER BY img.Id";

        var ids = new List<int>();
        await ReadForUserAsync(sql, userID, nameof(GetPhotoIds), reader => ids.Add(SqlHelper.GetInt(reader, "ImageId")));
        return ids;
    }

    private async Task ReadForUserAsync(string sql, int userID, string method, Action<SqlDataReader> read)
    {
        _log.LogInformation("[{Class}.{Method}] userID: {userID}", _class, method, userID);
        _log.LogInformation("[{Class}.{Method}] Executing SQL: '{SQL}'", _class, method, sql);

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();

        using var command = new SqlCommand(sql, connection);
        command.Parameters.AddWithValue("userID", userID);

        using var reader = await command.ExecuteReaderAsync();
        while (await reader.ReadAsync())
            read(reader);
    }

    public async Task<IList<Relation>> GetRelations(int userID)
    {
        const string sql = @"SELECT	rel.Id, rel.PrimaryUserId, prim.Username 'PrimaryUsername', primUserPhoto.ImageId 'PrimaryImageId', 
		                                rel.SecondaryUserId, sec.Username 'SecondaryUsername', secUserPhoto.ImageId 'SecondaryImageId', 
		                                rel.TypeId, rel.Inserted, rel.InsertedBy, typ.Name, typ.Shortcode, typ.Description
                                FROM	upf_Relation rel
                                JOIN	gen_Type typ ON typ.Id = rel.TypeId AND typ.Id != 114
                                JOIN	adm_User prim ON rel.PrimaryUserId = prim.Id
                                LEFT OUTER JOIN	upf_Image primUserPhoto ON rel.PrimaryUserId = primUserPhoto.UserId AND primUserPhoto.TypeId = 14
                                JOIN	adm_User sec ON rel.SecondaryUserId = sec.Id
                                LEFT OUTER JOIN	upf_Image secUserPhoto ON rel.SecondaryUserId = secUserPhoto.UserId AND secUserPhoto.TypeId = 14
                                WHERE	(rel.PrimaryUserId = @userID
	                                OR	rel.SecondaryUserId = @userID)
	                                AND	rel.Deleted IS NULL";
        _log.LogInformation("[{Class}.{Method}] userID: {userID}", _class, nameof(GetRelations), userID);
        _log.LogInformation("[{Class}.{Method}] Executing SQL: '{SQL}'", _class, nameof(GetRelations), sql);

        var list = new List<Relation>();
        using (var connection = new SqlConnection(_connectionString))
        {
            await connection.OpenAsync();

            using var command = new SqlCommand(sql, connection);
            command.Parameters.AddWithValue("userID", userID);

            using var reader = await command.ExecuteReaderAsync();
            while (await reader.ReadAsync())
            {
                int primUserID = SqlHelper.GetInt(reader, "PrimaryUserId");
                string prefix = primUserID != userID ? "Primary" : "Secondary";

                var relatedUser = new UserBasicEntity()
                {
                    ID = SqlHelper.GetInt(reader, $"{prefix}UserId"),
                    Username = reader.GetString(reader.GetOrdinal($"{prefix}Username")),
                    ProfilePhotoId = SqlHelper.GetInt(reader, $"{prefix}ImageId")
                };

                var type = new TypeEntity(SqlHelper.GetInt(reader, "TypeId"), reader.GetString(reader.GetOrdinal("Name")), reader.GetString(reader.GetOrdinal("Shortcode")))
                {
                    Description = reader.GetString(reader.GetOrdinal("Description"))
                };

                var entity = new Relation(SqlHelper.GetInt(reader, "ID"), relatedUser, type)
                {
                    Name = type.Name,
                    Inserted = SqlHelper.GetDateTime(reader, "Inserted"),
                    InsertedBy = SqlHelper.GetInt(reader, "InsertedBy")
                };

                list.Add(entity);
            }
        }

        return list;
    }

    public async Task<IList<Transaction>> GetTransactions(int userID, bool includePaid)
    {
        string sql = @"SELECT	debt.ID, debt.UserID, usr.Username, userPhoto.ImageId 'UserImageID', debt.Name, debt.Amount, debt.Inserted, debt.InsertedBy, debt.Deleted
                                FROM	upf_Debt debt
								JOIN	adm_User usr ON debt.UserID = usr.Id
								LEFT OUTER JOIN	upf_Image userPhoto ON debt.UserID = userPhoto.UserId AND userPhoto.TypeId = 14 
                                WHERE	debt.UserID = @userID ";
        if(!includePaid) 
            sql += " AND debt.Deleted IS NULL ";
        sql += "ORDER BY debt.Inserted";

        _log.LogInformation("[{Class}.{Method}] userID: {userID}", _class, nameof(GetTransactions), userID);
        _log.LogInformation("[{Class}.{Method}] Executing SQL: '{SQL}'", _class, nameof(GetTransactions), sql);

        var list = new List<Transaction>();
        using (var connection = new SqlConnection(_connectionString))
        {
            await connection.OpenAsync();

            using var command = new SqlCommand(sql, connection);
            command.Parameters.AddWithValue("userID", userID);

            using var reader = await command.ExecuteReaderAsync();
            while (await reader.ReadAsync())
            {
                var user = new UserBasicEntity()
                {
                    ID = SqlHelper.GetInt(reader, "UserID"),
                    Username = reader.GetString(reader.GetOrdinal("Username")),
                    ProfilePhotoId = SqlHelper.GetInt(reader, "UserImageID")
                };

                var entity = new Transaction(SqlHelper.GetInt(reader, "ID"), SqlHelper.GetInt(reader, "Amount"), reader.GetString(reader.GetOrdinal("Name")), user)
                {
                    Inserted = SqlHelper.GetDateTime(reader, "Inserted"),
                    InsertedBy = SqlHelper.GetInt(reader, "InsertedBy")
                };

                if(!reader.IsDBNull(reader.GetOrdinal("Deleted")))
                {
                    entity.Deleted = SqlHelper.GetDateTime(reader, "Deleted");
                }

                list.Add(entity);
            }
        }

        return list;
    }

    public async Task<Lookup?> GetLookup(int id)
    {
        const string sql = @"SELECT	[Id], [UserId], [TypeId], [ValueId], [Inserted], [InsertedBy], [Updated], [UpdatedBy], [Deleted]
                                FROM	[dbo].[upf_Lookup]
                                WHERE	[Id] = @id
                                AND	[Deleted] IS NULL";

        _log.LogInformation("[{Class}.{Method}] id: {id}", _class, nameof(GetLookup), id);
        _log.LogInformation("[{Class}.{Method}] Executing SQL: '{SQL}'", _class, nameof(GetLookup), sql);

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();

        using var command = new SqlCommand(sql, connection);
        command.Parameters.AddWithValue("id", id);

        using var reader = await command.ExecuteReaderAsync();
        if (await reader.ReadAsync())
        {
            var lookup = new Lookup(
                SqlHelper.GetInt(reader, "UserId"),
                SqlHelper.GetInt(reader, "TypeId"),
                SqlHelper.GetInt(reader, "ValueId"))
            {
                ID = SqlHelper.GetInt(reader, "Id"),
                Inserted = SqlHelper.GetDateTime(reader, "Inserted"),
                InsertedBy = SqlHelper.GetInt(reader, "InsertedBy"),
                Updated = SqlHelper.GetDateTimeNullable(reader, "Updated"),
                UpdatedBy = SqlHelper.GetNullableInt(reader, "UpdatedBy"),
                Deleted = SqlHelper.GetDateTimeNullable(reader, "Deleted")
            };

            return lookup;
        }

        return null;
    }

    public async Task<Lookup?> GetLookupByUserAndType(int userId, int typeId)
    {
        const string sql = @"SELECT	[Id], [UserId], [TypeId], [ValueId], [Inserted], [InsertedBy], [Updated], [UpdatedBy], [Deleted]
                                FROM	[dbo].[upf_Lookup]
                                WHERE	[UserId] = @userId
                                AND	[TypeId] = @typeId
                                AND	[Deleted] IS NULL";

        _log.LogInformation("[{Class}.{Method}] userId: {userId}, typeId: {typeId}", _class, nameof(GetLookupByUserAndType), userId, typeId);
        _log.LogInformation("[{Class}.{Method}] Executing SQL: '{SQL}'", _class, nameof(GetLookupByUserAndType), sql);

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();

        using var command = new SqlCommand(sql, connection);
        command.Parameters.AddWithValue("userId", userId);
        command.Parameters.AddWithValue("typeId", typeId);

        using var reader = await command.ExecuteReaderAsync();
        if (await reader.ReadAsync())
        {
            var lookup = new Lookup(
                SqlHelper.GetInt(reader, "UserId"),
                SqlHelper.GetInt(reader, "TypeId"),
                SqlHelper.GetInt(reader, "ValueId"))
            {
                ID = SqlHelper.GetInt(reader, "Id"),
                Inserted = SqlHelper.GetDateTime(reader, "Inserted"),
                InsertedBy = SqlHelper.GetInt(reader, "InsertedBy"),
                Updated = SqlHelper.GetDateTimeNullable(reader, "Updated"),
                UpdatedBy = SqlHelper.GetNullableInt(reader, "UpdatedBy"),
                Deleted = SqlHelper.GetDateTimeNullable(reader, "Deleted")
            };

            return lookup;
        }

        return null;
    }

    public async Task<int> CreateLookup(Lookup lookup)
    {
        const string sql = @"INSERT INTO [dbo].[upf_Lookup]
                                   ([UserId]
                                   ,[TypeId]
                                   ,[ValueId]
                                   ,[Inserted]
                                   ,[InsertedBy])
                                VALUES (@userId, @typeId, @valueId, @inserted, @insertedBy);
                                SELECT SCOPE_IDENTITY();";

        _log.LogInformation("[{Class}.{Method}] UserId: {UserId}, TypeId: {TypeId}, ValueId: {ValueId}", 
            _class, nameof(CreateLookup), lookup.UserId, lookup.TypeId, lookup.ValueId);
        _log.LogInformation("[{Class}.{Method}] Executing SQL: '{SQL}'", _class, nameof(CreateLookup), sql);

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();

        using var command = new SqlCommand(sql, connection);
        command.Parameters.AddWithValue("userId", lookup.UserId);
        command.Parameters.AddWithValue("typeId", lookup.TypeId);
        command.Parameters.AddWithValue("valueId", lookup.ValueId);
        command.Parameters.AddWithValue("inserted", lookup.Inserted);
        command.Parameters.AddWithValue("insertedBy", lookup.InsertedBy);

        var result = await command.ExecuteScalarAsync();
        if (result == null)
            return -1;
        return Convert.ToInt32(result);
    }

    public async Task<int> UpdateLookup(Lookup lookup)
    {
        if (lookup.ID <= 0)
        {
            throw new ArgumentException("Lookup ID is required for update", nameof(lookup));
        }

        var lookupId = lookup.ID;

        const string sql = @"UPDATE [dbo].[upf_Lookup]
                                SET [UserId] = @userId,
                                    [TypeId] = @typeId,
                                    [ValueId] = @valueId,
                                    [Updated] = GetDate(),
                                    [UpdatedBy] = @updatedBy
                                WHERE [Id] = @id
                                AND [Deleted] IS NULL";

        _log.LogInformation("[{Class}.{Method}] Id: {Id}, UserId: {UserId}, TypeId: {TypeId}, ValueId: {ValueId}", 
            _class, nameof(UpdateLookup), lookupId, lookup.UserId, lookup.TypeId, lookup.ValueId);
        _log.LogInformation("[{Class}.{Method}] Executing SQL: '{SQL}'", _class, nameof(UpdateLookup), sql);

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();

        using var command = new SqlCommand(sql, connection);
        command.Parameters.AddWithValue("id", lookupId);
        command.Parameters.AddWithValue("userId", lookup.UserId);
        command.Parameters.AddWithValue("typeId", lookup.TypeId);
        command.Parameters.AddWithValue("valueId", lookup.ValueId);
        command.Parameters.AddWithValue("updatedBy", lookup.UpdatedBy ?? lookup.InsertedBy);

        return await command.ExecuteNonQueryAsync();
    }

    public async Task<int> DeleteLookup(int id, int deletedBy)
    {
        const string sql = @"UPDATE [dbo].[upf_Lookup]
                                SET [Deleted] = GetDate(),
                                    [DeletedBy] = @deletedBy
                                WHERE [Id] = @id
                                AND [Deleted] IS NULL";

        _log.LogInformation("[{Class}.{Method}] Id: {Id}, DeletedBy: {DeletedBy}", 
            _class, nameof(DeleteLookup), id, deletedBy);
        _log.LogInformation("[{Class}.{Method}] Executing SQL: '{SQL}'", _class, nameof(DeleteLookup), sql);

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();

        using var command = new SqlCommand(sql, connection);
        command.Parameters.AddWithValue("id", id);
        command.Parameters.AddWithValue("deletedBy", deletedBy);

        return await command.ExecuteNonQueryAsync();
    }
}
