using Azure;
using Azure.Data.Tables;
using Ez.Hress.Notifications.UseCases;
using Ez.Hress.Shared.Entities;
using Microsoft.Extensions.Logging;

namespace Ez.Hress.Notifications.DataAccess;

// A member's partition has the row "news", with the time they last saw their notifications, and a row for each
// thing they have been notified about and haven't opened since.
public class NotificationSeenTableAccess : INotificationSeenDataAccess
{
    private const string NewsRowKey = "news";

    private readonly TableClient _table;
    private readonly EnsureCreatedOnce _ensureCreated;
    private readonly ILogger<NotificationSeenTableAccess> _logger;
    private readonly string _className;

    public NotificationSeenTableAccess(BlobConnectionInfo connectionInfo, ILogger<NotificationSeenTableAccess> logger)
    {
        _table = new TableClient(connectionInfo.ConnectionString, "NotificationSeen");
        _ensureCreated = new EnsureCreatedOnce(() => _table.CreateIfNotExistsAsync());
        _logger = logger;
        _className = nameof(NotificationSeenTableAccess);
    }

    public async Task<DateTime?> GetLastSeenAsync(int userID)
    {
        _logger.LogInformation("[{Class}.{Method}] Get last seen for user {UserID}", _className, nameof(GetLastSeenAsync), userID);
        await _ensureCreated.RunAsync();

        var response = await _table.GetEntityIfExistsAsync<TableEntity>(userID.ToString(), NewsRowKey);
        if (!response.HasValue)
        {
            return null;
        }

        var lastSeen = response.Value!.GetDateTimeOffset("LastSeen");
        return lastSeen?.UtcDateTime;
    }

    public async Task SetLastSeenAsync(int userID, DateTime seen)
    {
        _logger.LogInformation("[{Class}.{Method}] Set last seen for user {UserID}", _className, nameof(SetLastSeenAsync), userID);
        await _ensureCreated.RunAsync();

        var entity = new TableEntity(userID.ToString(), NewsRowKey)
        {
            ["LastSeen"] = new DateTimeOffset(DateTime.SpecifyKind(seen, DateTimeKind.Utc))
        };
        await _table.UpsertEntityAsync(entity);
    }

    public async Task<bool> TryAddUnopenedAsync(int userID, string key)
    {
        _logger.LogInformation("[{Class}.{Method}] Add '{Key}' for user {UserID}", _className, nameof(TryAddUnopenedAsync), key, userID);
        await _ensureCreated.RunAsync();

        try
        {
            await _table.AddEntityAsync(new TableEntity(userID.ToString(), key));
            return true;
        }
        catch (RequestFailedException ex) when (ex.Status == 409)
        {
            return false;
        }
    }

    public async Task RemoveUnopenedAsync(int userID, string key)
    {
        _logger.LogInformation("[{Class}.{Method}] Remove '{Key}' for user {UserID}", _className, nameof(RemoveUnopenedAsync), key, userID);
        await _ensureCreated.RunAsync();

        // A missing row isn't an error: the client returns the 404 instead of throwing.
        await _table.DeleteEntityAsync(userID.ToString(), key);
    }
}
