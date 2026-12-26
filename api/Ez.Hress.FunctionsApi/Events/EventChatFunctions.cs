using Ez.Hress.Events.Entities;
using Ez.Hress.Events.UseCases;
using Ez.Hress.Shared.UseCases;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Azure.Functions.Worker;
using Microsoft.Extensions.Logging;
using System.Text.Json;

namespace Ez.Hress.FunctionsApi.Events;

public class EventChatFunctions
{
    private static readonly JsonSerializerOptions RequestJsonOptions = new() { PropertyNameCaseInsensitive = true };

    private readonly AuthenticationInteractor _authenticationInteractor;
    private readonly EventChatInteractor _chatInteractor;
    private readonly ILogger<EventChatFunctions> _log;

    public EventChatFunctions(AuthenticationInteractor authenticationInteractor, EventChatInteractor chatInteractor, ILogger<EventChatFunctions> log)
    {
        _authenticationInteractor = authenticationInteractor;
        _chatInteractor = chatInteractor;
        _log = log;
    }

    [Function("eventMessages")]
    public Task<IActionResult> RunMessagesAsync(
        [HttpTrigger(AuthorizationLevel.Function, "get", "post", Route = "events/{id:int}/messages")] HttpRequest req, int id) =>
        RunAsync(req, nameof(RunMessagesAsync), async userId =>
        {
            if (!HttpMethods.IsPost(req.Method))
                return new OkObjectResult(await _chatInteractor.GetMessagesAsync(id, userId));

            var input = await ReadInputAsync(req);
            var message = await _chatInteractor.PostMessageAsync(id, userId, input.Text, input.ImageID);
            return new ObjectResult(message) { StatusCode = StatusCodes.Status201Created };
        });

    [Function("eventMessage")]
    public Task<IActionResult> RunMessageAsync(
        [HttpTrigger(AuthorizationLevel.Function, "put", "delete", Route = "events/{id:int}/messages/{messageId:int}")] HttpRequest req, int id, int messageId) =>
        RunAsync(req, nameof(RunMessageAsync), async userId =>
        {
            if (HttpMethods.IsDelete(req.Method))
            {
                await _chatInteractor.DeleteMessageAsync(id, messageId, userId);
                return new NoContentResult();
            }

            var input = await ReadInputAsync(req);
            return new OkObjectResult(await _chatInteractor.EditMessageAsync(id, messageId, userId, input.Text, input.ImageID));
        });

    private static async Task<EventMessageInput> ReadInputAsync(HttpRequest req) =>
        await JsonSerializer.DeserializeAsync<EventMessageInput>(req.Body, RequestJsonOptions) ?? new EventMessageInput();

    // Only for logged-in users. Turns the exceptions from the chat into responses.
    private async Task<IActionResult> RunAsync(HttpRequest req, string method, Func<int, Task<IActionResult>> action)
    {
        _log.LogInformation("[{Class}.{Method}] C# HTTP trigger function processed a request.", nameof(EventChatFunctions), method);

        if (!AuthenticationUtil.GetAuthenticatedUserID(_authenticationInteractor, req.Headers, _log, out var userId))
            return new UnauthorizedResult();

        try
        {
            return await action(userId);
        }
        catch (JsonException)
        {
            return new BadRequestObjectResult("Invalid message.");
        }
        catch (ArgumentException ex)
        {
            _log.LogWarning("[{Class}.{Method}] Validation failed: {Message}", nameof(EventChatFunctions), method, ex.Message);
            return new BadRequestObjectResult(ex.Message);
        }
        catch (KeyNotFoundException ex)
        {
            _log.LogInformation("[{Class}.{Method}] Not found: {Message}", nameof(EventChatFunctions), method, ex.Message);
            return new NotFoundObjectResult(ex.Message);
        }
        catch (UnauthorizedAccessException ex)
        {
            _log.LogWarning("[{Class}.{Method}] Forbidden: {Message}", nameof(EventChatFunctions), method, ex.Message);
            return new ObjectResult(ex.Message) { StatusCode = StatusCodes.Status403Forbidden };
        }
        catch (Exception ex)
        {
            _log.LogError(ex, "[{Class}.{Method}] Unhandled error", nameof(EventChatFunctions), method);
            throw;
        }
    }
}
