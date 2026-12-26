using Ez.Hress.Shared.UseCases;
using Microsoft.AspNetCore.Http;
using Microsoft.Azure.Functions.Worker;
using Microsoft.Azure.Functions.Worker.Middleware;
using Microsoft.Extensions.Logging;

namespace Ez.Hress.FunctionsApi;

/// <summary>
/// Answers 401 to requests with a token from a login that has been ended, also where no login is needed:
/// the web app then drops the token, instead of looking logged in. Runs before every function, so none has to check.
/// </summary>
public class LoginEndedMiddleware : IFunctionsWorkerMiddleware
{
    /// <summary>Tells the web app this 401 from others.</summary>
    internal const string LoginEnded = "login_ended";

    private const string _class = nameof(LoginEndedMiddleware);
    private readonly LoginStatusInteractor _loginStatus;
    private readonly ILogger<LoginEndedMiddleware> _log;

    public LoginEndedMiddleware(LoginStatusInteractor loginStatus, ILogger<LoginEndedMiddleware> log)
    {
        _loginStatus = loginStatus;
        _log = log;
    }

    public Task Invoke(FunctionContext context, FunctionExecutionDelegate next)
    {
        var httpContext = context.GetHttpContext();
        return httpContext == null ? next(context) : InvokeAsync(httpContext, () => next(context));
    }

    internal async Task InvokeAsync(HttpContext context, Func<Task> next)
    {
        var token = AuthenticationUtil.GetToken(context.Request.Headers);
        if (token == null || !await _loginStatus.HasEndedAsync(token))
        {
            await next();
            return;
        }

        _log.LogInformation("[{Class}.{Method}] Refused: the login has been ended.", _class, nameof(InvokeAsync));
        context.Response.StatusCode = StatusCodes.Status401Unauthorized;
        context.Response.Headers.CacheControl = "no-store";
        await context.Response.WriteAsJsonAsync(new { error = LoginEnded });
    }
}
