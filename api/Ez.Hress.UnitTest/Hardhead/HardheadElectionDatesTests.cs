using Ez.Hress.Hardhead.Entities;
using Ez.Hress.Hardhead.UseCases;
using Ez.Hress.Shared.Entities;
using Ez.Hress.Shared.UseCases;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using Moq;
using System.Globalization;

namespace Ez.Hress.UnitTest.Hardhead;

public class HardheadElectionDatesTests
{
    private const int UserID = 2630;

    private readonly Mock<IHardheadDataAccess> _hardheadDataAccessMock = new();
    private readonly Mock<IElectionVoterDataAccess> _voterDataAccessMock = new();
    private readonly Mock<IElectionVoteDataAccess> _voteDataAccessMock = new();
    private readonly Mock<IConfiguration> _configMock = new();
    private readonly Mock<ILogger<HardheadElectionInteractor>> _logMock = new();

    private sealed class FixedTime(string utc) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() =>
            DateTimeOffset.Parse(utc, CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal);
    }

    private HardheadElectionInteractor CreateInteractor(string now, string? start, string? end)
    {
        _configMock.Setup(c => c["Hress.Monthly.REP_HEAD.Year"]).Returns("5300");
        _configMock.Setup(c => c["Hress.Monthly.REP_HEAD.ElectionStart"]).Returns(start);
        _configMock.Setup(c => c["Hress.Monthly.REP_HEAD.ElectionEnd"]).Returns(end);
        _hardheadDataAccessMock.Setup(h => h.GetHardheadUsers(It.IsAny<int>())).ReturnsAsync(new List<HardheadUser>());
        _voteDataAccessMock.Setup(v => v.SaveVote(It.IsAny<VoteEntity>())).ReturnsAsync(true);

        return new HardheadElectionInteractor(
            new Mock<IAwardDataAccess>().Object,
            _hardheadDataAccessMock.Object,
            new ElectionInteractor(_voterDataAccessMock.Object, _voteDataAccessMock.Object),
            new Mock<IRuleChangeDataAccess>().Object,
            new AwardNominationInteractor(new Mock<IAwardNominationDataAccess>().Object, new Mock<ILogger<AwardNominationInteractor>>().Object),
            _configMock.Object,
            _logMock.Object,
            new FixedTime(now));
    }

    [Theory]
    [InlineData("2026-12-25 23:59:59", "2026-12-26", "2027-01-02", false)]
    [InlineData("2026-12-26 00:00:00", "2026-12-26", "2027-01-02", true)]
    [InlineData("2027-01-02 23:59:59", "2026-12-26", "2027-01-02", true)]
    [InlineData("2027-01-03 00:00:00", "2026-12-26", "2027-01-02", false)]
    [InlineData("2027-01-02 17:59:59", "2026-12-26 12:00", "2027-01-02 18:00", true)]
    [InlineData("2027-01-02 18:00:00", "2026-12-26 12:00", "2027-01-02 18:00", false)]
    [InlineData("2026-12-26 11:59:59", "2026-12-26 12:00", "2027-01-02 18:00", false)]
    [InlineData("2027-01-01 12:00:00", null, "2027-01-02", false)]
    [InlineData("2027-01-01 12:00:00", "2026-12-26", null, false)]
    [InlineData("2027-01-01 12:00:00", "26.12.2026", "2027-01-02", false)]
    public void GetStatus_IsOpenOnlyBetweenTheDates(string now, string? start, string? end, bool expected)
    {
        Assert.Equal(expected, CreateInteractor(now, start, end).GetStatus().IsOpen);
    }

    [Fact]
    public async Task AfterEnd_AccessAndVotesAreRejected()
    {
        var interactor = CreateInteractor("2027-01-03 00:00:00", "2026-12-26", "2027-01-02");

        await Assert.ThrowsAsync<ElectionClosedException>(() => interactor.CheckAccessAsync(UserID));
        await Assert.ThrowsAsync<ElectionClosedException>(() => interactor.SaveVoterAsync(UserID, 361));
        await Assert.ThrowsAsync<ElectionClosedException>(() => interactor.SaveVoteAsync(CreateVote(), UserID));
        await Assert.ThrowsAsync<ElectionClosedException>(() => interactor.SaveVotesAsync([CreateVote(), CreateVote()], 100, UserID));

        _voteDataAccessMock.Verify(v => v.SaveVote(It.IsAny<VoteEntity>()), Times.Never);
        _voterDataAccessMock.Verify(v => v.SaveVoter(It.IsAny<VoterEntity>()), Times.Never);
    }

    [Theory]
    [InlineData("2027-01-02 23:59:59", "2027-01-02")] // last moment
    [InlineData("2026-12-01 12:00:00", "2027-01-02")] // before the start
    [InlineData("2027-01-03 12:00:00", null)]
    [InlineData("2027-01-03 12:00:00", "rugl")]
    public async Task NotEnded_AccessAndVotesAreAllowed(string now, string? end)
    {
        var interactor = CreateInteractor(now, "2026-12-26", end);

        Assert.Null(await interactor.CheckAccessAsync(UserID));
        Assert.True(await interactor.SaveVoteAsync(CreateVote(), UserID));
        await interactor.SaveVoterAsync(UserID, 361);

        _voteDataAccessMock.Verify(v => v.SaveVote(It.IsAny<VoteEntity>()), Times.Once);
        _voterDataAccessMock.Verify(v => v.SaveVoter(It.IsAny<VoterEntity>()), Times.Exactly(2));
    }

    private static VoteEntity CreateVote() => new(Guid.NewGuid(), 364, "1");
}
