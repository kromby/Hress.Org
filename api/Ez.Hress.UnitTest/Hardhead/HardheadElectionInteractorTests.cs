using Ez.Hress.Hardhead.Entities;
using Ez.Hress.Hardhead.UseCases;
using Ez.Hress.Shared.Entities;
using Ez.Hress.Shared.UseCases;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using Moq;

namespace Ez.Hress.UnitTest.Hardhead;

public class HardheadElectionInteractorTests
{
    private const int UserID = 2630;
    private const int VotingYearID = 5300;

    private readonly Mock<IAwardDataAccess> _awardDataAccessMock = new();
    private readonly Mock<IHardheadDataAccess> _hardheadDataAccessMock = new();
    private readonly Mock<IElectionVoterDataAccess> _voterDataAccessMock = new();
    private readonly Mock<IElectionVoteDataAccess> _voteDataAccessMock = new();
    private readonly Mock<IRuleChangeDataAccess> _ruleChangeDataAccessMock = new();
    private readonly Mock<IAwardNominationDataAccess> _nominationDataAccessMock = new();
    private readonly Mock<IConfiguration> _configMock = new();
    private readonly Mock<ILogger<HardheadElectionInteractor>> _logMock = new();

    public HardheadElectionInteractorTests()
    {
        _configMock.Setup(c => c["Hress.Monthly.REP_HEAD.AppsForVoter"]).Returns("8");
        _configMock.Setup(c => c["Hress.Monthly.REP_HEAD.AppsForCenturionVoter"]).Returns("6");
        _configMock.Setup(c => c["Hress.Monthly.REP_HEAD.TwentyYearID"]).Returns("5000");
        _configMock.Setup(c => c["Hress.Monthly.REP_HEAD.Year"]).Returns(VotingYearID.ToString());

        _awardDataAccessMock.Setup(a => a.GetAwards(null)).ReturnsAsync(() => new List<Award>
        {
            new() { ID = 360, Name = "Vonbrigði" },
            new() { ID = 361, Name = "Mynd ársins" },
            new() { ID = 362, Name = "Kvöld ársins" },
            new() { ID = 363, Name = "Nýliði" },
            new() { ID = 364, Name = "Harðhaus ársins" },
            new() { ID = 5284, Name = "Stallone" },
        });

        _nominationDataAccessMock.Setup(n => n.GetNominations(It.IsAny<int>())).ReturnsAsync(() => new List<Nomination>());

        _hardheadDataAccessMock.Setup(h => h.GetHardheadUsers(VotingYearID)).ReturnsAsync(new List<HardheadUser>
        {
            new() { ID = UserID, Attended = 10 },
        });
    }

    private HardheadElectionInteractor CreateInteractor()
    {
        var electionInteractor = new ElectionInteractor(_voterDataAccessMock.Object, _voteDataAccessMock.Object);
        var nominationInteractor = new AwardNominationInteractor(_nominationDataAccessMock.Object, new Mock<ILogger<AwardNominationInteractor>>().Object);
        return new HardheadElectionInteractor(_awardDataAccessMock.Object, _hardheadDataAccessMock.Object, electionInteractor, _ruleChangeDataAccessMock.Object, nominationInteractor, _configMock.Object, _logMock.Object);
    }

    private void SetupNominations(int typeID, params int[] nomineeIDs)
    {
        _nominationDataAccessMock.Setup(n => n.GetNominations(typeID))
            .ReturnsAsync(() => nomineeIDs.Select(id => new Nomination(typeID, id, "Tilnefning")).ToList());
    }

    private void SetupVoter(int lastStepID)
    {
        _voterDataAccessMock.Setup(v => v.GetVoter(UserID)).ReturnsAsync(new VoterEntity { ID = UserID, LastStepID = lastStepID });
    }

    [Fact]
    public async Task CheckAccess_NoNewRules_SkipsNewRulesStep()
    {
        SetupVoter(50);
        _ruleChangeDataAccessMock.Setup(r => r.GetRuleChanges()).ReturnsAsync(new List<RuleChange>
        {
            new(RuleChangeType.Update, 1, "Breyting") { RuleID = 11 },
            new(RuleChangeType.Delete, 2, "Niðurfelling") { RuleID = 12 },
        });

        var result = await CreateInteractor().CheckAccessAsync(UserID);

        Assert.NotNull(result);
        Assert.Equal(101, result.ID);
    }

    [Fact]
    public async Task CheckAccess_HasNewRules_ReturnsNewRulesStep()
    {
        SetupVoter(50);
        _ruleChangeDataAccessMock.Setup(r => r.GetRuleChanges()).ReturnsAsync(new List<RuleChange>
        {
            new(RuleChangeType.Create, 1, "Ný regla"),
        });

        var result = await CreateInteractor().CheckAccessAsync(UserID);

        Assert.NotNull(result);
        Assert.Equal(100, result.ID);
    }

    [Fact]
    public async Task CheckAccess_NoRuleChangesForExistingRules_SkipsRuleChangesStep()
    {
        SetupVoter(100);
        _ruleChangeDataAccessMock.Setup(r => r.GetRuleChanges()).ReturnsAsync(new List<RuleChange>
        {
            new(RuleChangeType.Create, 1, "Ný regla"),
        });

        var result = await CreateInteractor().CheckAccessAsync(UserID);

        Assert.NotNull(result);
        Assert.Equal(102, result.ID);
    }

    [Fact]
    public async Task CheckAccess_HasRuleChangesForExistingRules_ReturnsRuleChangesStep()
    {
        SetupVoter(100);
        _ruleChangeDataAccessMock.Setup(r => r.GetRuleChanges()).ReturnsAsync(new List<RuleChange>
        {
            new(RuleChangeType.Delete, 2, "Niðurfelling") { RuleID = 12 },
        });

        var result = await CreateInteractor().CheckAccessAsync(UserID);

        Assert.NotNull(result);
        Assert.Equal(101, result.ID);
    }

    [Fact]
    public async Task CheckAccess_NoRuleChangesAtAll_SkipsBothRuleSteps()
    {
        SetupVoter(50);
        _ruleChangeDataAccessMock.Setup(r => r.GetRuleChanges()).ReturnsAsync(new List<RuleChange>());

        var result = await CreateInteractor().CheckAccessAsync(UserID);

        Assert.NotNull(result);
        Assert.Equal(102, result.ID);
    }

    [Fact]
    public async Task CheckAccess_PastRuleSteps_DoesNotReadRuleChanges()
    {
        SetupVoter(102);
        SetupNominations(360, 2700);

        var result = await CreateInteractor().CheckAccessAsync(UserID);

        Assert.NotNull(result);
        Assert.Equal(360, result.ID);
        _ruleChangeDataAccessMock.Verify(r => r.GetRuleChanges(), Times.Never);
    }

    [Fact]
    public async Task CheckAccess_NoDisappointmentNominations_SkipsDisappointmentStep()
    {
        SetupVoter(102);

        var result = await CreateInteractor().CheckAccessAsync(UserID);

        Assert.NotNull(result);
        Assert.Equal(361, result.ID);
    }

    [Fact]
    public async Task CheckAccess_OnlySelfNominatedForStallone_SkipsStalloneStep()
    {
        SetupVoter(364);
        SetupNominations(5284, UserID);

        var result = await CreateInteractor().CheckAccessAsync(UserID);

        Assert.Null(result);
    }

    [Fact]
    public async Task CheckAccess_HasStalloneNominations_ReturnsStalloneStep()
    {
        SetupVoter(364);
        SetupNominations(5284, UserID, 2700);

        var result = await CreateInteractor().CheckAccessAsync(UserID);

        Assert.NotNull(result);
        Assert.Equal(5284, result.ID);
    }
}
