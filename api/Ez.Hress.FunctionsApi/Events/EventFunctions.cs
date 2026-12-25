using Ez.Hress.Events.Entities;
using Ez.Hress.Events.UseCases;
using Ez.Hress.Shared.UseCases;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Azure.Functions.Worker;
using Microsoft.Extensions.Logging;
using System.Text.Json;

namespace Ez.Hress.FunctionsApi.Events;

public class EventFunctions
{
    private const string InvalidBody = "Beiðnin er ekki gild.";

    private static readonly JsonSerializerOptions RequestJsonOptions = new() { PropertyNameCaseInsensitive = true };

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

    [Function("eventsPost")]
    public async Task<IActionResult> RunEventCreateAsync(
        [HttpTrigger(AuthorizationLevel.Function, "post", Route = "events")] HttpRequest req)
    {
        _log.LogInformation("[{Class}.{Method}] C# HTTP trigger function processed a request.", nameof(EventFunctions), nameof(RunEventCreateAsync));

        if (!AuthenticationUtil.GetAuthenticatedUserID(_authenticationInteractor, req.Headers, _log, out var userId))
            return new UnauthorizedResult();

        try
        {
            var created = await _eventInteractor.CreateEventAsync(await ReadInputAsync(req), userId);
            return new CreatedResult($"/api/events/{created.ID}", created);
        }
        catch (ArgumentException aex)
        {
            _log.LogWarning("[{Class}.{Method}] Validation failed: {Message}", nameof(EventFunctions), nameof(RunEventCreateAsync), aex.Message);
            return new BadRequestObjectResult(aex.Message);
        }
        catch (Exception ex)
        {
            _log.LogError(ex, "[{Class}.{Method}] Unhandled error", nameof(EventFunctions), nameof(RunEventCreateAsync));
            throw;
        }
    }

    [Function("eventsPut")]
    public async Task<IActionResult> RunEventUpdateAsync(
        [HttpTrigger(AuthorizationLevel.Function, "put", Route = "events/{id:int}")] HttpRequest req, int id)
    {
        _log.LogInformation("[{Class}.{Method}] C# HTTP trigger function processed a request.", nameof(EventFunctions), nameof(RunEventUpdateAsync));

        if (!AuthenticationUtil.GetAuthenticatedUserID(_authenticationInteractor, req.Headers, _log, out var userId))
            return new UnauthorizedResult();

        try
        {
            var updated = await _eventInteractor.UpdateEventAsync(id, await ReadInputAsync(req), userId);
            return updated == null ? new NotFoundResult() : new OkObjectResult(updated);
        }
        catch (ArgumentException aex)
        {
            _log.LogWarning("[{Class}.{Method}] Validation failed: {Message}", nameof(EventFunctions), nameof(RunEventUpdateAsync), aex.Message);
            return new BadRequestObjectResult(aex.Message);
        }
        catch (Exception ex)
        {
            _log.LogError(ex, "[{Class}.{Method}] Unhandled error", nameof(EventFunctions), nameof(RunEventUpdateAsync));
            throw;
        }
    }

    /// <exception cref="ArgumentException">The body is empty or isn't valid JSON.</exception>
    private static async Task<EventInput> ReadInputAsync(HttpRequest req)
    {
        using var reader = new StreamReader(req.Body);
        var body = await reader.ReadToEndAsync();

        try
        {
            return JsonSerializer.Deserialize<EventInput>(body, RequestJsonOptions) ?? throw new ArgumentException(InvalidBody);
        }
        catch (JsonException ex)
        {
            throw new ArgumentException(InvalidBody, ex);
        }
    }
}
