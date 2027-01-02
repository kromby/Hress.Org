using Ez.Hress.Scripts.UseCases;
using Ez.Hress.Shared.UseCases;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Azure.Functions.Worker;
using Microsoft.Extensions.Logging;
using System.Text.Json;

namespace Ez.Hress.FunctionsApi.News;

public class NewsCommentRequest
{
    public string? Content { get; set; }
}

public class NewsCommentFunctions
{
    private static readonly JsonSerializerOptions RequestJsonOptions = new() { PropertyNameCaseInsensitive = true };

    private readonly TokenValidator _tokenValidator;
    private readonly NewsCommentInteractor _commentInteractor;
    private readonly ILogger<NewsCommentFunctions> _log;

    public NewsCommentFunctions(
        TokenValidator tokenValidator,
        NewsCommentInteractor commentInteractor,
        ILogger<NewsCommentFunctions> log)
    {
        _tokenValidator = tokenValidator;
        _commentInteractor = commentInteractor;
        _log = log;
    }

    [Function("newsComments")]
    public Task<IActionResult> RunCommentsAsync(
        [HttpTrigger(AuthorizationLevel.Function, "get", "post", Route = "news/{id:int}/comments")] HttpRequest req, int id) =>
        RunAsync(req, nameof(RunCommentsAsync), async userId =>
        {
            if (HttpMethods.IsPost(req.Method))
            {
                var request = await ReadRequestAsync(req);
                if (request == null)
                {
                    return new BadRequestResult();
                }

                var created = await _commentInteractor.AddCommentAsync(id, userId, request.Content);
                return new CreatedResult($"/api/news/{id}/comments/{created.ID}", created);
            }

            var comments = await _commentInteractor.GetCommentsAsync(id);
            return new OkObjectResult(comments);
        });

    [Function("newsComment")]
    public Task<IActionResult> RunCommentAsync(
        [HttpTrigger(AuthorizationLevel.Function, "put", "delete", Route = "news/{id:int}/comments/{commentId:int}")] HttpRequest req, int id, int commentId) =>
        RunAsync(req, nameof(RunCommentAsync), async userId =>
        {
            if (HttpMethods.IsDelete(req.Method))
            {
                await _commentInteractor.DeleteCommentAsync(id, commentId, userId);
                return new NoContentResult();
            }

            var request = await ReadRequestAsync(req);
            if (request == null)
            {
                return new BadRequestResult();
            }

            var updated = await _commentInteractor.UpdateCommentAsync(id, commentId, userId, request.Content);
            return new OkObjectResult(updated);
        });

    private static async Task<NewsCommentRequest?> ReadRequestAsync(HttpRequest req)
    {
        var requestBody = await new StreamReader(req.Body).ReadToEndAsync();
        if (string.IsNullOrWhiteSpace(requestBody))
        {
            return null;
        }

        return JsonSerializer.Deserialize<NewsCommentRequest>(requestBody, RequestJsonOptions);
    }

    private async Task<IActionResult> RunAsync(HttpRequest req, string methodName, Func<int, Task<IActionResult>> action)
    {
        _log.LogInformation("[{Class}.{Method}] C# HTTP trigger function processed a request.", nameof(NewsCommentFunctions), methodName);

        var isJWTValid = AuthenticationUtil.GetAuthenticatedUserID(_tokenValidator, req.Headers, _log, out int userID);
        if (!isJWTValid)
        {
            _log.LogInformation("[{Class}.{Method}] JWT is not valid!", nameof(NewsCommentFunctions), methodName);
            return new UnauthorizedResult();
        }

        try
        {
            return await action(userID);
        }
        catch (JsonException)
        {
            return new BadRequestResult();
        }
        catch (ArgumentException aex)
        {
            _log.LogWarning("[{Class}.{Method}] Validation failed: {Message}", nameof(NewsCommentFunctions), methodName, aex.Message);
            return new BadRequestObjectResult(new { error = aex.Message });
        }
        catch (KeyNotFoundException)
        {
            return new NotFoundResult();
        }
        catch (UnauthorizedAccessException uaex)
        {
            _log.LogWarning("[{Class}.{Method}] Forbidden: {Message}", nameof(NewsCommentFunctions), methodName, uaex.Message);
            return new StatusCodeResult(StatusCodes.Status403Forbidden);
        }
        catch (Exception ex)
        {
            _log.LogError(ex, "[{Class}.{Method}] Unhandled error", nameof(NewsCommentFunctions), methodName);
            throw;
        }
    }
}
