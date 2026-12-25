using Ez.Hress.Events.Entities;
using Ez.Hress.Events.UseCases;
using Ez.Hress.Shared.UseCases;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Azure.Functions.Worker;
using Microsoft.Extensions.Logging;
using System.Text.Json;

namespace Ez.Hress.FunctionsApi.Events;

public class EventRsvpFunctions
{
    private static readonly JsonSerializerOptions RequestJsonOptions = new() { PropertyNameCaseInsensitive = true };

    private readonly AuthenticationInteractor _authenticationInteractor;
    private readonly EventRsvpInteractor _rsvpInteractor;
    private readonly ILogger<EventRsvpFunctions> _log;

    public EventRsvpFunctions(AuthenticationInteractor authenticationInteractor, EventRsvpInteractor rsvpInteractor, ILogger<EventRsvpFunctions> log)
    {
        _authenticationInteractor = authenticationInteractor;
        _rsvpInteractor = rsvpInteractor;
        _log = log;
    }

    [Function("eventRsvps")]
    public async Task<IActionResult> RunRsvpsAsync(
        [HttpTrigger(AuthorizationLevel.Function, "get", Route = "events/{id:int}/rsvps")] HttpRequest req, int id)
    {
        _log.LogInformation("[{Class}.{Method}] C# HTTP trigger function processed a request.", nameof(EventRsvpFunctions), nameof(RunRsvpsAsync));

        if (!AuthenticationUtil.GetAuthenticatedUserID(_authenticationInteractor, req.Headers, _log, out _))
            return new UnauthorizedResult();

        try
        {
            var rsvps = await _rsvpInteractor.GetRsvpsAsync(id);
            return rsvps == null ? new NotFoundResult() : new OkObjectResult(rsvps);
        }
        catch (Exception ex)
        {
            _log.LogError(ex, "[{Class}.{Method}] Unhandled error", nameof(EventRsvpFunctions), nameof(RunRsvpsAsync));
            throw;
        }
    }

    [Function("eventRsvpPut")]
    public async Task<IActionResult> RunRsvpSaveAsync(
        [HttpTrigger(AuthorizationLevel.Function, "put", Route = "events/{id:int}/rsvp")] HttpRequest req, int id)
    {
        _log.LogInformation("[{Class}.{Method}] C# HTTP trigger function processed a request.", nameof(EventRsvpFunctions), nameof(RunRsvpSaveAsync));

        if (!AuthenticationUtil.GetAuthenticatedUserID(_authenticationInteractor, req.Headers, _log, out var userId))
            return new UnauthorizedResult();

        try
        {
            var input = await JsonSerializer.DeserializeAsync<RsvpInput>(req.Body, RequestJsonOptions);
            var rsvps = await _rsvpInteractor.SaveRsvpAsync(id, input?.Answer, userId);
            return rsvps == null ? new NotFoundResult() : new OkObjectResult(rsvps);
        }
        catch (JsonException)
        {
            return new BadRequestObjectResult("Beiðnin er ekki gild.");
        }
        catch (ArgumentException aex)
        {
            _log.LogWarning("[{Class}.{Method}] Validation failed: {Message}", nameof(EventRsvpFunctions), nameof(RunRsvpSaveAsync), aex.Message);
            return new BadRequestObjectResult(aex.Message);
        }
        catch (Exception ex)
        {
            _log.LogError(ex, "[{Class}.{Method}] Unhandled error", nameof(EventRsvpFunctions), nameof(RunRsvpSaveAsync));
            throw;
        }
    }
}
