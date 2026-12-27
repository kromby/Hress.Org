using Ez.Hress.FunctionsApi.Missions;
using Ez.Hress.MajorEvents.Entities;
using Ez.Hress.MajorEvents.UseCases;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;
using Moq;

namespace Ez.Hress.UnitTest.MajorEvents;

public class MissionFunctionsTests
{
    private static readonly Mission Skeifan = new() { ID = 4868, Number = 45, Location = "Skeifan" };

    private readonly Mock<IMissionDataAccess> _dataAccess = new();
    private readonly MissionFunctions _functions;

    public MissionFunctionsTests()
    {
        _dataAccess.Setup(d => d.GetAllAsync()).ReturnsAsync([Skeifan]);
        _dataAccess.Setup(d => d.GetByIdAsync(Skeifan.ID)).ReturnsAsync(Skeifan);
        _dataAccess.Setup(d => d.GetAttendeesAsync(Skeifan.ID)).ReturnsAsync([]);
        _dataAccess.Setup(d => d.GetPhotoIdsAsync(Skeifan.ID)).ReturnsAsync([]);
        _dataAccess.Setup(d => d.GetCommentsAsync(Skeifan.ID)).ReturnsAsync([]);
        _dataAccess.Setup(d => d.GetRatingsAsync(Skeifan.ID)).ReturnsAsync(new Dictionary<int, int>());

        var interactor = new MissionInteractor(_dataAccess.Object, Mock.Of<ILogger<MissionInteractor>>());
        _functions = new MissionFunctions(interactor, Mock.Of<ILogger<MissionFunctions>>());
    }

    [Fact]
    public async Task Missions_ReturnsAll()
    {
        var result = Assert.IsType<OkObjectResult>(await _functions.RunMissionsAsync(Request()));
        Assert.Equal([Skeifan], Assert.IsAssignableFrom<IList<Mission>>(result.Value));
    }

    [Fact]
    public async Task Mission_ReturnsDetails()
    {
        var result = Assert.IsType<OkObjectResult>(await _functions.RunMissionAsync(Request(), Skeifan.ID));
        Assert.Same(Skeifan, Assert.IsType<MissionDetails>(result.Value).Mission);
    }

    [Fact]
    public async Task Mission_Unknown_Returns404() =>
        Assert.IsType<NotFoundResult>(await _functions.RunMissionAsync(Request(), 1));

    private static HttpRequest Request() => new DefaultHttpContext().Request;
}
