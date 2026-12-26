using Ez.Hress.Shared.UseCases;
using Microsoft.AspNetCore.Http;
using Microsoft.Azure.Functions.Worker;
using Microsoft.Azure.Functions.Worker.Middleware;
using Microsoft.Extensions.Logging;

namespace Ez.Hress.FunctionsApi;

/// <summary>
/// Answers 401 to requests without a valid token. Runs before every function, so new functions require login
/// unless they are added to <see cref="OpenFunctions"/>.
/// </summary>
public class LoginRequiredMiddleware : IFunctionsWorkerMiddleware
{
    /// <summary>Tells the web app this 401 from others.</summary>
    internal const string LoginRequired = "login_required";

    /// <summary>Functions that work without login. Browsers can't send the token when they load an image or a video.</summary>
    internal static readonly IReadOnlySet<string> OpenFunctions = new HashSet<string> { "imagesContent", "videosContent" };

    private const string _class = nameof(LoginRequiredMiddleware);
    private readonly AuthenticationInteractor _authenticationInteractor;
    private readonly ILogger<LoginRequiredMiddleware> _log;

    public LoginRequiredMiddleware(AuthenticationInteractor authenticationInteractor, ILogger<LoginRequiredMiddleware> log)
    {
        _authenticationInteractor = authenticationInteractor;
        _log = log;
    }

    public Task Invoke(FunctionContext context, FunctionExecutionDelegate next)
    {
        var httpContext = context.GetHttpContext();
        return httpContext == null ? next(context) : InvokeAsync(httpContext, context.FunctionDefinition.Name, () => next(context));
    }

    internal async Task InvokeAsync(HttpContext context, string functionName, Func<Task> next)
    {
        if (OpenFunctions.Contains(functionName)
            || AuthenticationUtil.GetAuthenticatedUserID(_authenticationInteractor, context.Request.Headers, _log, out _))
        {
            await next();
            return;
        }

        _log.LogInformation("[{Class}.{Method}] Refused: {Function} requires login.", _class, nameof(InvokeAsync), functionName);
        context.Response.StatusCode = StatusCodes.Status401Unauthorized;
        context.Response.Headers.CacheControl = "no-store";
        await context.Response.WriteAsJsonAsync(new { error = LoginRequired });
    }
}
