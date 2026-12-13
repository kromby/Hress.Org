using System.Text.Json;
using Ez.Hress.BeerRater.Entities;
using Ez.Hress.BeerRater.UseCases;
using Ez.Hress.Shared.UseCases;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Azure.Functions.Worker;
using Microsoft.Extensions.Logging;

namespace Ez.Hress.FunctionsApi.Beer;

public class BeerEditFunctions
{
    private const string _class = nameof(BeerEditFunctions);
    private const string InvalidBody = "Send the beer's name, producer, country and alcoholPercentage.";
    private static readonly JsonSerializerOptions RequestJsonOptions = new() { PropertyNameCaseInsensitive = true };

    private readonly AuthenticationInteractor _authenticationInteractor;
    private readonly BeerEditInteractor _beerEditInteractor;
    private readonly ILogger<BeerEditFunctions> _log;

    public BeerEditFunctions(AuthenticationInteractor authenticationInteractor, BeerEditInteractor beerEditInteractor, ILogger<BeerEditFunctions> log)
    {
        _authenticationInteractor = authenticationInteractor;
        _beerEditInteractor = beerEditInteractor;
        _log = log;
    }

    [Function("beerPermissions")]
    public IActionResult RunPermissions([HttpTrigger(AuthorizationLevel.Function, "get", Route = "beer/permissions")] HttpRequest req)
    {
        const string method = nameof(RunPermissions);

        _log.LogInformation("[{Class}.{Method}] C# HTTP trigger function processed a request.", _class, method);

        var isJWTValid = AuthenticationUtil.GetAuthenticatedUserID(_authenticationInteractor, req.Headers, _log, out int userID);
        if (!isJWTValid)
        {
            _log.LogInformation("[{Class}.{Method}] JWT is not valid!", _class, method);
            return new UnauthorizedResult();
        }

        try
        {
            return new OkObjectResult(_beerEditInteractor.GetPermissions(userID));
        }
        catch (Exception ex)
        {
            return BeerResults.From(ex, _log);
        }
    }

    [Function("beerEdit")]
    public async Task<IActionResult> RunEditAsync([HttpTrigger(AuthorizationLevel.Function, "put", Route = "beer/beers/{beerID}")] HttpRequest req, string beerID)
    {
        const string method = nameof(RunEditAsync);

        _log.LogInformation("[{Class}.{Method}] C# HTTP trigger function processed a request.", _class, method);

        var isJWTValid = AuthenticationUtil.GetAuthenticatedUserID(_authenticationInteractor, req.Headers, _log, out int userID);
        if (!isJWTValid)
        {
            _log.LogInformation("[{Class}.{Method}] JWT is not valid!", _class, method);
            return new UnauthorizedResult();
        }

        try
        {
            // Non-admins are turned away before the body is even read.
            _beerEditInteractor.EnsureCanEdit(userID);

            var requestBody = await new StreamReader(req.Body).ReadToEndAsync();
            var beer = JsonSerializer.Deserialize<NewBeer>(requestBody, RequestJsonOptions);
            if (beer == null)
                return new BadRequestObjectResult(InvalidBody);

            var updated = await _beerEditInteractor.UpdateAsync(beerID, beer, userID);
            return new OkObjectResult(updated);
        }
        catch (JsonException)
        {
            return new BadRequestObjectResult(InvalidBody);
        }
        catch (Exception ex)
        {
            return BeerResults.From(ex, _log);
        }
    }
}
