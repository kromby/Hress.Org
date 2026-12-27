using Ez.Hress.MajorEvents.UseCases;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Azure.Functions.Worker;
using Microsoft.Extensions.Logging;
using System;
using System.Diagnostics;
using System.Threading.Tasks;

namespace Ez.Hress.FunctionsApi.Missions;

public class MissionFunctions
{
    private const string _class = nameof(MissionFunctions);
    private readonly MissionInteractor _missionInteractor;
    private readonly ILogger<MissionFunctions> _log;

    public MissionFunctions(MissionInteractor missionInteractor, ILogger<MissionFunctions> log)
    {
        _missionInteractor = missionInteractor;
        _log = log;
    }

    [Function("missions")]
    public Task<IActionResult> RunMissionsAsync(
        [HttpTrigger(AuthorizationLevel.Function, "get", Route = "missions")] HttpRequest req) =>
        RunAsync(nameof(RunMissionsAsync), async () => new OkObjectResult(await _missionInteractor.GetMissionsAsync()));

    [Function("mission")]
    public Task<IActionResult> RunMissionAsync(
        [HttpTrigger(AuthorizationLevel.Function, "get", Route = "missions/{id:int}")] HttpRequest req, int id) =>
        RunAsync(nameof(RunMissionAsync), async () =>
        {
            var mission = await _missionInteractor.GetMissionAsync(id);
            return mission == null ? new NotFoundResult() : new OkObjectResult(mission);
        });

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
