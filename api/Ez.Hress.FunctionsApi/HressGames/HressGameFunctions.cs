using Ez.Hress.MajorEvents.UseCases;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Azure.Functions.Worker;
using Microsoft.Extensions.Logging;
using System;
using System.Diagnostics;
using System.Threading.Tasks;

namespace Ez.Hress.FunctionsApi.HressGames;

public class HressGameFunctions
{
    private const string _class = nameof(HressGameFunctions);
    private readonly HressGameInteractor _hressGameInteractor;
    private readonly ILogger<HressGameFunctions> _log;

    public HressGameFunctions(HressGameInteractor hressGameInteractor, ILogger<HressGameFunctions> log)
    {
        _hressGameInteractor = hressGameInteractor;
        _log = log;
    }

    [Function("hressGames")]
    public Task<IActionResult> RunGamesAsync(
        [HttpTrigger(AuthorizationLevel.Function, "get", Route = "hressgames")] HttpRequest req) =>
        RunAsync(nameof(RunGamesAsync), async () => new OkObjectResult(await _hressGameInteractor.GetGamesAsync()));

    [Function("hressGame")]
    public Task<IActionResult> RunGameAsync(
        [HttpTrigger(AuthorizationLevel.Function, "get", Route = "hressgames/{id:int}")] HttpRequest req, int id) =>
        RunAsync(nameof(RunGameAsync), async () => OkOrNotFound(await _hressGameInteractor.GetGameAsync(id)));

    [Function("hressGameChallenges")]
    public Task<IActionResult> RunChallengesAsync(
        [HttpTrigger(AuthorizationLevel.Function, "get", Route = "hressgames/challenges")] HttpRequest req) =>
        RunAsync(nameof(RunChallengesAsync), async () => new OkObjectResult(await _hressGameInteractor.GetChallengesAsync()));

    [Function("hressGameChallenge")]
    public Task<IActionResult> RunChallengeAsync(
        [HttpTrigger(AuthorizationLevel.Function, "get", Route = "hressgames/challenges/{id:int}")] HttpRequest req, int id) =>
        RunAsync(nameof(RunChallengeAsync), async () => OkOrNotFound(await _hressGameInteractor.GetChallengeAsync(id)));

    private static IActionResult OkOrNotFound(object? value) =>
        value == null ? new NotFoundResult() : new OkObjectResult(value);

    private async Task<IActionResult> RunAsync(string method, Func<Task<IActionResult>> getResult)
    {
        var stopwatch = Stopwatch.StartNew();
        try
        {
            return await getResult();
        }
        catch (Exception ex)
        {
            _log.LogError(ex, "[{Class}.{Method}] Unhandled error", _class, method);
            throw;
        }
        finally
        {
            _log.LogInformation("[{Class}.{Method}] Elapsed: {Elapsed} ms.", _class, method, stopwatch.ElapsedMilliseconds);
        }
    }
}
