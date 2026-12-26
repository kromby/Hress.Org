using Ez.Hress.Events.UseCases;
using Ez.Hress.Shared.UseCases;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Azure.Functions.Worker;
using Microsoft.Extensions.Logging;

namespace Ez.Hress.FunctionsApi.Events;

public class EventConnectionFunctions
{
    private readonly AuthenticationInteractor _authenticationInteractor;
    private readonly EventConnectionInteractor _connectionInteractor;
    private readonly ILogger<EventConnectionFunctions> _log;

    public EventConnectionFunctions(AuthenticationInteractor authenticationInteractor, EventConnectionInteractor connectionInteractor, ILogger<EventConnectionFunctions> log)
    {
        _authenticationInteractor = authenticationInteractor;
        _connectionInteractor = connectionInteractor;
        _log = log;
    }

    /// <summary>What an event can be connected to. Give the event's id when changing one.</summary>
    [Function("eventConnections")]
    public Task<IActionResult> RunOptionsAsync(
        [HttpTrigger(AuthorizationLevel.Function, "get", Route = "events/connections")] HttpRequest req) =>
        RunAsync(req, nameof(RunOptionsAsync), async () =>
        {
            int? eventId = int.TryParse(req.Query["eventId"], out var id) ? id : null;
            return new OkObjectResult(await _connectionInteractor.GetOptionsAsync(eventId));
        });

    /// <summary>The event connected to a Hardhead night or dinner party. 204 when there is none.</summary>
    [Function("eventConnected")]
    public Task<IActionResult> RunConnectedEventAsync(
        [HttpTrigger(AuthorizationLevel.Function, "get", Route = "events/connected/{connectedId:int}")] HttpRequest req, int connectedId) =>
        RunAsync(req, nameof(RunConnectedEventAsync), async () =>
        {
            var entity = await _connectionInteractor.GetConnectedEventAsync(connectedId);
            return entity == null ? new NoContentResult() : new OkObjectResult(entity);
        });

    // Events are only for logged-in users.
    private async Task<IActionResult> RunAsync(HttpRequest req, string method, Func<Task<IActionResult>> action)
    {
        _log.LogInformation("[{Class}.{Method}] C# HTTP trigger function processed a request.", nameof(EventConnectionFunctions), method);

        if (!AuthenticationUtil.GetAuthenticatedUserID(_authenticationInteractor, req.Headers, _log, out _))
            return new UnauthorizedResult();

        try
        {
            return await action();
        }
        catch (Exception ex)
        {
            _log.LogError(ex, "[{Class}.{Method}] Unhandled error", nameof(EventConnectionFunctions), method);
            throw;
        }
    }
}
