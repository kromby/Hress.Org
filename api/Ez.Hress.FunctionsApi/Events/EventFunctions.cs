using Ez.Hress.Events.UseCases;
using Ez.Hress.Shared.UseCases;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Azure.Functions.Worker;
using Microsoft.Extensions.Logging;

namespace Ez.Hress.FunctionsApi.Events;

public class EventFunctions
{
    private readonly AuthenticationInteractor _authenticationInteractor;
    private readonly EventInteractor _eventInteractor;
    private readonly ILogger<EventFunctions> _log;

    public EventFunctions(AuthenticationInteractor authenticationInteractor, EventInteractor eventInteractor, ILogger<EventFunctions> log)
    {
        _authenticationInteractor = authenticationInteractor;
        _eventInteractor = eventInteractor;
        _log = log;
    }

    [Function("events")]
    public async Task<IActionResult> RunEventsAsync(
        [HttpTrigger(AuthorizationLevel.Function, "get", Route = "events")] HttpRequest req)
    {
        _log.LogInformation("[{Class}.{Method}] C# HTTP trigger function processed a request.", nameof(EventFunctions), nameof(RunEventsAsync));

        var isAuthenticated = AuthenticationUtil.GetAuthenticatedUserID(_authenticationInteractor, req.Headers, _log, out _);
        _ = bool.TryParse(req.Query["includeNotShown"], out var includeNotShown);

        try
        {
            return new OkObjectResult(await _eventInteractor.GetUpcomingEventsAsync(includeNotShown, isAuthenticated));
        }
        catch (UnauthorizedAccessException)
        {
            return new UnauthorizedResult();
        }
        catch (Exception ex)
        {
            _log.LogError(ex, "[{Class}.{Method}] Unhandled error", nameof(EventFunctions), nameof(RunEventsAsync));
            throw;
        }
    }

    [Function("eventsById")]
    public async Task<IActionResult> RunEventByIdAsync(
        [HttpTrigger(AuthorizationLevel.Function, "get", Route = "events/{id:int}")] HttpRequest req, int id)
    {
        _log.LogInformation("[{Class}.{Method}] C# HTTP trigger function processed a request.", nameof(EventFunctions), nameof(RunEventByIdAsync));

        var isAuthenticated = AuthenticationUtil.GetAuthenticatedUserID(_authenticationInteractor, req.Headers, _log, out _);

        try
        {
            // A private event is also a 404 when logged out, so the response doesn't reveal that it exists.
            var entity = await _eventInteractor.GetEventAsync(id, isAuthenticated);
            return entity == null ? new NotFoundResult() : new OkObjectResult(entity);
        }
        catch (Exception ex)
        {
            _log.LogError(ex, "[{Class}.{Method}] Unhandled error", nameof(EventFunctions), nameof(RunEventByIdAsync));
            throw;
        }
    }
}
