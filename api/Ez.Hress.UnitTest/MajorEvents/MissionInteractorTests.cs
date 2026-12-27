using Ez.Hress.MajorEvents.Entities;
using Ez.Hress.MajorEvents.UseCases;
using Ez.Hress.Shared.Entities;
using Microsoft.Extensions.Logging;
using Moq;

namespace Ez.Hress.UnitTest.MajorEvents;

public class MissionInteractorTests
{
    private const int MissionId = 4868;

    private readonly Mock<IMissionDataAccess> _dataAccess = new(MockBehavior.Strict);
    private readonly MissionInteractor _interactor;

    public MissionInteractorTests()
    {
        _interactor = new MissionInteractor(_dataAccess.Object, Mock.Of<ILogger<MissionInteractor>>());
    }

    [Fact]
    public async Task GetMissions_OrdersByNumberDescending()
    {
        _dataAccess.Setup(d => d.GetAllAsync())
            .ReturnsAsync([new Mission { Number = 1 }, new Mission { Number = 45 }, new Mission { Number = 3 }]);

        var missions = await _interactor.GetMissionsAsync();

        Assert.Equal([45, 3, 1], missions.Select(mission => mission.Number));
    }

    [Fact]
    public async Task GetMission_UnknownId_ReturnsNull()
    {
        // The mock is strict, so any other call to the data access fails the test.
        _dataAccess.Setup(d => d.GetByIdAsync(MissionId)).ReturnsAsync((Mission?)null);

        Assert.Null(await _interactor.GetMissionAsync(MissionId));
    }

    [Fact]
    public async Task GetMission_FillsInCommenterRating()
    {
        SetupMission(comments: [Comment(2630), Comment(2627)], ratings: new Dictionary<int, int> { [2630] = 6 });

        var details = await _interactor.GetMissionAsync(MissionId);

        Assert.Equal([6, 0], details!.Comments.Select(comment => comment.Rating));
    }

    [Fact]
    public async Task GetMission_BuildsPhotoLinks()
    {
        SetupMission(photoIds: [5]);

        var details = await _interactor.GetMissionAsync(MissionId);

        var photo = Assert.Single(details!.Photos);
        Assert.Equal(5, photo.ID);
        Assert.Equal("/api/images/5/content", photo.Href);
    }

    [Fact]
    public async Task GetMission_NoCommentsPhotosOrAttendees_ReturnsEmptyLists()
    {
        SetupMission();

        var details = await _interactor.GetMissionAsync(MissionId);

        Assert.Equal(MissionId, details!.Mission.ID);
        Assert.Empty(details.Comments);
        Assert.Empty(details.Photos);
        Assert.Empty(details.Attendees);
    }

    [Fact]
    public void Mission_DateString_IsIcelandic()
    {
        Assert.Equal("6. júní 2009", new Mission { Date = new DateTime(2009, 6, 6) }.DateString);
    }

    private static MissionComment Comment(int userId) =>
        new() { User = new UserBasicEntity { ID = userId }, Text = "Fínt" };

    private void SetupMission(IList<MissionComment>? comments = null, IDictionary<int, int>? ratings = null, IList<int>? photoIds = null)
    {
        _dataAccess.Setup(d => d.GetByIdAsync(MissionId)).ReturnsAsync(new Mission { ID = MissionId, Number = 45 });
        _dataAccess.Setup(d => d.GetAttendeesAsync(MissionId)).ReturnsAsync([]);
        _dataAccess.Setup(d => d.GetPhotoIdsAsync(MissionId)).ReturnsAsync(photoIds ?? []);
        _dataAccess.Setup(d => d.GetCommentsAsync(MissionId)).ReturnsAsync(comments ?? []);
        _dataAccess.Setup(d => d.GetRatingsAsync(MissionId)).ReturnsAsync(ratings ?? new Dictionary<int, int>());
    }
}
