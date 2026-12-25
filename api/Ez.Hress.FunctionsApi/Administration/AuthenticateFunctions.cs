using System;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging;
using System.Diagnostics;
using Ez.Hress.Shared.UseCases;
using Microsoft.Azure.Functions.Worker;

namespace Ez.Hress.FunctionsApi.Administration;

public class AuthenticateFunctions
{
    private readonly AuthenticationInteractor _authenticationInteractor;
    private readonly ILogger<AuthenticateFunctions> _log;
    private readonly string _class = nameof(AuthenticateFunctions);

    public AuthenticateFunctions(AuthenticationInteractor authenticationInteractor, ILogger<AuthenticateFunctions> log)
    {
        _authenticationInteractor = authenticationInteractor;
        _log = log;
    }

    [Function("authenticateMagic")]
    public async Task<IActionResult> RunMagic([HttpTrigger(AuthorizationLevel.Function, "post", Route = "authenticate/magic")] HttpRequest req)
    {
        var stopwatch = new Stopwatch();
        stopwatch.Start();

        _log.LogInformation("[RunMagic] C# HTTP trigger function processed a request.");

        var isJWTValid = AuthenticationUtil.GetAuthenticatedUserID(_authenticationInteractor, req.Headers, _log, out int userID);
        if (!isJWTValid)
        {
            _log.LogInformation("[RunMagic] JWT is not valid!");
            return new UnauthorizedResult();
        }

        try
        {
            var code = await _authenticationInteractor.CreateMagicCodeAsync(userID);
            return new OkObjectResult(code);
        }
        catch (ArgumentException aex)
        {
            _log.LogError(aex, "[RunMagic] Invalid input");
            return new BadRequestObjectResult(aex.Message);
        }
        catch (UnauthorizedAccessException uaex)
        {
            _log.LogError(uaex, "[RunMagic] Unauthorized");
            return new UnauthorizedResult();
        }
        catch (Exception ex)
        {
            _log.LogError(ex, "[RunMagic] Unhandled error");
            throw;
        }
        finally
        {
            stopwatch.Stop();
            _log.LogInformation($"[RunMagic] Elapsed: {stopwatch.ElapsedMilliseconds} ms.");
        }
    }
}
