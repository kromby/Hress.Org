using Ez.Hress.Chat.Entities;
using Ez.Hress.Chat.UseCases;
using Ez.Hress.Shared.UseCases;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Azure.Functions.Worker;
using Microsoft.Extensions.Logging;
using System.Text.Json;

namespace Ez.Hress.FunctionsApi.Chat;

public class ChatFunctions
{
    private const int DefaultPageSize = 10;

    private static readonly JsonSerializerOptions RequestJsonOptions = new() { PropertyNameCaseInsensitive = true };

    private readonly AuthenticationInteractor _authenticationInteractor;
    private readonly ChatThreadInteractor _chatInteractor;
    private readonly ILogger<ChatFunctions> _log;

    public ChatFunctions(AuthenticationInteractor authenticationInteractor, ChatThreadInteractor chatInteractor, ILogger<ChatFunctions> log)
    {
        _authenticationInteractor = authenticationInteractor;
        _chatInteractor = chatInteractor;
        _log = log;
    }

    [Function("chats")]
    public Task<IActionResult> RunChatsAsync(
        [HttpTrigger(AuthorizationLevel.Function, "get", "post", Route = "chats")] HttpRequest req) =>
        RunAsync(req, nameof(RunChatsAsync), async userId =>
        {
            if (HttpMethods.IsPost(req.Method))
            {
                var input = await ReadInputAsync<ChatInput>(req);
                var chat = await _chatInteractor.CreateThreadAsync(userId, input.CategoryID, input.Name);
                return new ObjectResult(chat) { StatusCode = StatusCodes.Status201Created };
            }

            var categoryId = GetNumber(req, "categoryID");
            var page = GetNumber(req, "page") ?? 1;
            var pageSize = GetNumber(req, "pageSize") ?? DefaultPageSize;
            if (!req.Query.ContainsKey("query"))
                return new OkObjectResult(await _chatInteractor.GetThreadsAsync(userId, categoryId, page, pageSize));

            if (categoryId != null)
                throw new ArgumentException("A search covers all categories.");
            return new OkObjectResult(await _chatInteractor.SearchAsync(userId, req.Query["query"], page, pageSize));
        });

    [Function("chatCategories")]
    public Task<IActionResult> RunCategoriesAsync(
        [HttpTrigger(AuthorizationLevel.Function, "get", Route = "chats/categories")] HttpRequest req) =>
        RunAsync(req, nameof(RunCategoriesAsync), async userId => new OkObjectResult(await _chatInteractor.GetCategoriesAsync(userId)));

    [Function("chat")]
    public Task<IActionResult> RunChatAsync(
        [HttpTrigger(AuthorizationLevel.Function, "get", Route = "chats/{id:int}")] HttpRequest req, int id) =>
        RunAsync(req, nameof(RunChatAsync), async userId => new OkObjectResult(await _chatInteractor.GetThreadAsync(id, userId)));

    [Function("chatMessages")]
    public Task<IActionResult> RunMessagesAsync(
        [HttpTrigger(AuthorizationLevel.Function, "get", "post", Route = "chats/{id:int}/messages")] HttpRequest req, int id) =>
        RunAsync(req, nameof(RunMessagesAsync), async userId =>
        {
            if (!HttpMethods.IsPost(req.Method))
                return new OkObjectResult(await _chatInteractor.GetMessagesAsync(id, userId, GetNumber(req, "before")));

            var input = await ReadInputAsync<ChatMessageInput>(req);
            var message = await _chatInteractor.PostMessageAsync(id, userId, input.Text, input.ImageID);
            return new ObjectResult(message) { StatusCode = StatusCodes.Status201Created };
        });

    [Function("chatMessage")]
    public Task<IActionResult> RunMessageAsync(
        [HttpTrigger(AuthorizationLevel.Function, "put", "delete", Route = "chats/{id:int}/messages/{messageId:int}")] HttpRequest req, int id, int messageId) =>
        RunAsync(req, nameof(RunMessageAsync), async userId =>
        {
            if (HttpMethods.IsDelete(req.Method))
            {
                await _chatInteractor.DeleteMessageAsync(id, messageId, userId);
                return new NoContentResult();
            }

            var input = await ReadInputAsync<ChatMessageInput>(req);
            return new OkObjectResult(await _chatInteractor.EditMessageAsync(id, messageId, userId, input.Text, input.ImageID));
        });

    // Null if it's left out. Throws ArgumentException if it isn't a number.
    private static int? GetNumber(HttpRequest req, string name)
    {
        if (!req.Query.TryGetValue(name, out var value))
            return null;

        return int.TryParse(value, out var number) ? number : throw new ArgumentException($"'{name}' must be a number.");
    }

    private static async Task<T> ReadInputAsync<T>(HttpRequest req) where T : new() =>
        await JsonSerializer.DeserializeAsync<T>(req.Body, RequestJsonOptions) ?? new T();

    // Only for logged-in users. Turns the exceptions from the chat into responses.
    private async Task<IActionResult> RunAsync(HttpRequest req, string method, Func<int, Task<IActionResult>> action)
    {
        _log.LogInformation("[{Class}.{Method}] C# HTTP trigger function processed a request.", nameof(ChatFunctions), method);

        if (!AuthenticationUtil.GetAuthenticatedUserID(_authenticationInteractor, req.Headers, _log, out var userId))
            return new UnauthorizedResult();

        try
        {
            return await action(userId);
        }
        catch (JsonException)
        {
            return new BadRequestObjectResult("Invalid input.");
        }
        catch (ArgumentException ex)
        {
            _log.LogWarning("[{Class}.{Method}] Validation failed: {Message}", nameof(ChatFunctions), method, ex.Message);
            return new BadRequestObjectResult(ex.Message);
        }
        catch (KeyNotFoundException ex)
        {
            _log.LogInformation("[{Class}.{Method}] Not found: {Message}", nameof(ChatFunctions), method, ex.Message);
            return new NotFoundObjectResult(ex.Message);
        }
        catch (UnauthorizedAccessException ex)
        {
            _log.LogWarning("[{Class}.{Method}] Forbidden: {Message}", nameof(ChatFunctions), method, ex.Message);
            return new ObjectResult(ex.Message) { StatusCode = StatusCodes.Status403Forbidden };
        }
        catch (Exception ex)
        {
            _log.LogError(ex, "[{Class}.{Method}] Unhandled error", nameof(ChatFunctions), method);
            throw;
        }
    }
}
