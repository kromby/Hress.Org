using Ez.Hress.Shared.Entities;
using Ez.Hress.Shared.UseCases;
using Microsoft.Extensions.Logging;
using System.Data.SqlClient;

namespace Ez.Hress.Shared.DataAccess;

public class AuthenticationSqlAccess : IAuthenticationDataAccess
{
    private readonly ILogger<AuthenticationSqlAccess> _log;
    private readonly string _connectionString;

    public AuthenticationSqlAccess(DbConnectionInfo connectionInfo, ILogger<AuthenticationSqlAccess> log)
    {
        _connectionString = connectionInfo.ConnectionString;
        _log = log;
    }

    public async Task<int> SaveMagicCode(int userID, string code, DateTime expires)
    {
        var sql = @"INSERT INTO [dbo].[adm_MagicCode]([Code],[InsertedBy],[Deleted])
                        VALUES (@code, @insertedBy, @deleted)";

        using var connection = new SqlConnection(_connectionString);
        await connection.OpenAsync();

        using var command = new SqlCommand(sql, connection);
        command.Parameters.Add(new SqlParameter("code", code));
        command.Parameters.Add(new SqlParameter("insertedBy", userID));
        command.Parameters.Add(new SqlParameter("deleted", expires));

        return await command.ExecuteNonQueryAsync();
    }
}
