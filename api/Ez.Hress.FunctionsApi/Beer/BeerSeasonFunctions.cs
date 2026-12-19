using Ez.Hress.BeerRater.UseCases;
using Ez.Hress.Shared.UseCases;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Azure.Functions.Worker;
using Microsoft.Extensions.Logging;

namespace Ez.Hress.FunctionsApi.Beer;

public class BeerSeasonFunctions
{
    private const string _class = nameof(BeerSeasonFunctions);

    private readonly AuthenticationInteractor _authenticationInteractor;
    private readonly SeasonInteractor _seasonInteractor;
    private readonly RankingInteractor _rankingInteractor;
    private readonly ILogger<BeerSeasonFunctions> _log;

    public BeerSeasonFunctions(AuthenticationInteractor authenticationInteractor, SeasonInteractor seasonInteractor, RankingInteractor rankingInteractor, ILogger<BeerSeasonFunctions> log)
    {
        _authenticationInteractor = authenticationInteractor;
        _seasonInteractor = seasonInteractor;
        _rankingInteractor = rankingInteractor;
        _log = log;
    }

    [Function("beerCurrentSeason")]
    public async Task<IActionResult> RunCurrentSeasonAsync([HttpTrigger(AuthorizationLevel.Function, "get", Route = "beer/seasons/current")] HttpRequest req)
    {
        const string method = nameof(RunCurrentSeasonAsync);

        _log.LogInformation("[{Class}.{Method}] C# HTTP trigger function processed a request.", _class, method);

        var isJWTValid = AuthenticationUtil.GetAuthenticatedUserID(_authenticationInteractor, req.Headers, _log, out int _);
        if (!isJWTValid)
        {
            _log.LogInformation("[{Class}.{Method}] JWT is not valid!", _class, method);
            return new UnauthorizedResult();
        }

        try
        {
            var season = await _seasonInteractor.GetCurrentSeasonAsync();
            return season == null ? new NotFoundResult() : new OkObjectResult(season);
        }
        catch (Exception ex)
        {
            return BeerResults.From(ex, _log);
        }
    }

    // The season's top beer, or 204 No Content until enough beers have enough ratings.
    [Function("beerSeasonTop")]
    public async Task<IActionResult> RunTopBeerAsync([HttpTrigger(AuthorizationLevel.Function, "get", Route = "beer/seasons/{seasonID}/top")] HttpRequest req, string seasonID)
    {
        const string method = nameof(RunTopBeerAsync);

        _log.LogInformation("[{Class}.{Method}] C# HTTP trigger function processed a request.", _class, method);

        var isJWTValid = AuthenticationUtil.GetAuthenticatedUserID(_authenticationInteractor, req.Headers, _log, out int _);
        if (!isJWTValid)
        {
            _log.LogInformation("[{Class}.{Method}] JWT is not valid!", _class, method);
            return new UnauthorizedResult();
        }

        try
        {
            var top = await _rankingInteractor.GetTopBeerAsync(seasonID);
            return top == null ? new NoContentResult() : new OkObjectResult(top);
        }
        catch (Exception ex)
        {
            return BeerResults.From(ex, _log);
        }
    }

    // The winners of the earlier seasons of the same type, newest first.
    [Function("beerSeasonWinners")]
    public async Task<IActionResult> RunWinnersAsync([HttpTrigger(AuthorizationLevel.Function, "get", Route = "beer/seasons/{seasonID}/winners")] HttpRequest req, string seasonID)
    {
        const string method = nameof(RunWinnersAsync);

        _log.LogInformation("[{Class}.{Method}] C# HTTP trigger function processed a request.", _class, method);

        var isJWTValid = AuthenticationUtil.GetAuthenticatedUserID(_authenticationInteractor, req.Headers, _log, out int _);
        if (!isJWTValid)
        {
            _log.LogInformation("[{Class}.{Method}] JWT is not valid!", _class, method);
            return new UnauthorizedResult();
        }

        try
        {
            var winners = await _rankingInteractor.GetWinnersAsync(seasonID);
            return new OkObjectResult(winners);
        }
        catch (Exception ex)
        {
            return BeerResults.From(ex, _log);
        }
    }
}
