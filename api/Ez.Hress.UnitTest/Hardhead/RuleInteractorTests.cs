using Ez.Hress.Hardhead.Entities;
using Ez.Hress.Hardhead.UseCases;
using Ez.Hress.Shared.UseCases;
using Microsoft.Extensions.Logging;
using Moq;

namespace Ez.Hress.UnitTest.Hardhead;

public class RuleInteractorTests
{
    private readonly Mock<IRuleDataAccess> _ruleDataAccessMock;
    private readonly Mock<IRuleChangeDataAccess> _ruleChangeDataAccessMock;
    private readonly Mock<ITypeInteractor> _typeInteractorMock;
    private readonly Mock<ILogger<RuleInteractor>> _ruleInteractorLogMock;

    public RuleInteractorTests()
    {
        _ruleDataAccessMock = new Mock<IRuleDataAccess>();
        _ruleChangeDataAccessMock = new Mock<IRuleChangeDataAccess>(MockBehavior.Strict);
        _typeInteractorMock = new Mock<ITypeInteractor>();
        _ruleInteractorLogMock = new Mock<ILogger<RuleInteractor>>();
    }

    [Fact]
    public async Task GetRuleChangesOK_TestAsync()
    {
        // ARRANGE
        IList<RuleChange> list = new List<RuleChange>()
        {
            new RuleChange(RuleChangeType.Create, 23532, "Hinrik hefur í fortíðinni" ),
            new RuleChange(RuleChangeType.Delete, 21707, "Nóg að hafa þetta undir klæðnaður"),
            new RuleChange(RuleChangeType.Update, 21717, "Óþarfi því í reglu 5.6"),
        };
        _ruleChangeDataAccessMock.Setup(rc => rc.GetRuleChanges()).Returns(Task.FromResult(list));
        int typeID = 209;
        _typeInteractorMock.Setup(t => t.GetEzType(typeID)).Returns(Task.FromResult(new Hress.Shared.Entities.TypeEntity(typeID, "Unit test", "UNIT-TEST")));
        RuleInteractor interactor = new(_ruleDataAccessMock.Object, _ruleChangeDataAccessMock.Object, _typeInteractorMock.Object, _ruleInteractorLogMock.Object);
        

        // ACT
        var result = await interactor.GetRuleChangesAsync(typeID);

        // ASSERT
        Assert.NotNull(result);
        Assert.Single(result);
        _ruleChangeDataAccessMock.Verify();
    }

    [Fact]
    public async Task GetRulesWithChanges_GroupsChangesUnderRulesInChapterOrder_TestAsync()
    {
        // ARRANGE
        IList<RuleChange> changes = new List<RuleChange>()
        {
            new RuleChange(RuleChangeType.Update, 1, "Breyting á grein 2.1") { ID = "u1", RuleID = 201, RuleText = "Ný grein 2.1 með nægum texta", Inserted = new DateTime(2026, 11, 2) },
            new RuleChange(RuleChangeType.Delete, 1, "Fella niður grein 1.2") { ID = "d1", RuleID = 102, Inserted = new DateTime(2026, 11, 3) },
            new RuleChange(RuleChangeType.Update, 1, "Önnur breyting á 2.1") { ID = "u0", RuleID = 201, RuleText = "Önnur ný grein 2.1 með texta", Inserted = new DateTime(2026, 11, 1) },
            new RuleChange(RuleChangeType.Create, 1, "Ný regla") { ID = "c1", RuleText = "Alveg ný regla sem bætist við", Inserted = new DateTime(2026, 11, 4) },
        };
        _ruleChangeDataAccessMock.Setup(rc => rc.GetRuleChanges()).ReturnsAsync(changes);

        _ruleDataAccessMock.Setup(r => r.GetRules()).ReturnsAsync(new List<RuleParent>
        {
            new() { ID = 10, Number = 1 },
            new() { ID = 20, Number = 2 },
        });
        _ruleDataAccessMock.Setup(r => r.GetRules(10)).ReturnsAsync(new List<RuleChild>
        {
            new() { ID = 101, Name = "Grein 1.1", ParentNumber = 1, Number = 1 },
            new() { ID = 102, Name = "Grein 1.2", ParentNumber = 1, Number = 2 },
        });
        _ruleDataAccessMock.Setup(r => r.GetRules(20)).ReturnsAsync(new List<RuleChild>
        {
            new() { ID = 201, Name = "Grein 2.1", ParentNumber = 2, Number = 1 },
        });

        _typeInteractorMock.Setup(t => t.GetEzType(210)).ReturnsAsync(new Hress.Shared.Entities.TypeEntity(210, "Breyting", "UPDATE"));
        _typeInteractorMock.Setup(t => t.GetEzType(211)).ReturnsAsync(new Hress.Shared.Entities.TypeEntity(211, "Niðurfelling", "DELETE"));

        RuleInteractor interactor = new(_ruleDataAccessMock.Object, _ruleChangeDataAccessMock.Object, _typeInteractorMock.Object, _ruleInteractorLogMock.Object);

        // ACT
        var result = await interactor.GetRulesWithChangesAsync();

        // ASSERT
        Assert.Collection(result,
            rule =>
            {
                Assert.Equal(102, rule.ID);
                Assert.Equal("Grein 1.2", rule.Name);
                Assert.Equal(1, rule.ParentNumber);
                Assert.Equal(2, rule.Number);
                var change = Assert.Single(rule.Changes);
                Assert.Equal("d1", change.ID);
                Assert.Equal("Niðurfelling", change.TypeName);
            },
            rule =>
            {
                Assert.Equal(201, rule.ID);
                Assert.Equal(new[] { "u0", "u1" }, rule.Changes.Select(c => c.ID));
                Assert.All(rule.Changes, c => Assert.Equal("Breyting", c.TypeName));
            });
        _typeInteractorMock.Verify(t => t.GetEzType(210), Times.Once);
        _typeInteractorMock.Verify(t => t.GetEzType(209), Times.Never);
    }

    [Fact]
    public async Task GetRulesWithChanges_NoUpdatesOrDeletes_ReturnsEmptyWithoutLoadingRules_TestAsync()
    {
        // ARRANGE
        IList<RuleChange> changes = new List<RuleChange>()
        {
            new RuleChange(RuleChangeType.Create, 1, "Ný regla") { ID = "c1", RuleText = "Alveg ný regla sem bætist við" },
        };
        _ruleChangeDataAccessMock.Setup(rc => rc.GetRuleChanges()).ReturnsAsync(changes);
        RuleInteractor interactor = new(_ruleDataAccessMock.Object, _ruleChangeDataAccessMock.Object, _typeInteractorMock.Object, _ruleInteractorLogMock.Object);

        // ACT
        var result = await interactor.GetRulesWithChangesAsync();

        // ASSERT
        Assert.Empty(result);
        _ruleDataAccessMock.Verify(r => r.GetRules(), Times.Never);
    }

    [Fact]
    public async Task GetRulesAsync_AttachesChildRulesInOneBatchedCall_TestAsync()
    {
        // ARRANGE
        _ruleDataAccessMock.Setup(r => r.GetRules()).ReturnsAsync(new List<RuleParent>
        {
            new() { ID = 10, Name = "Kafli 1", Number = 1 },
            new() { ID = 20, Name = "Kafli 2", Number = 2 },
        });
        _ruleDataAccessMock.Setup(r => r.GetAllChildRules()).ReturnsAsync(new Dictionary<int, IList<RuleChild>>
        {
            {
                10,
                new List<RuleChild>
                {
                    new() { ID = 101, Name = "Regla 1.1", Number = 1 },
                    new() { ID = 102, Name = "Regla 1.2", Number = 2 },
                }
            }
        });

        RuleInteractor interactor = new(_ruleDataAccessMock.Object, _ruleChangeDataAccessMock.Object, _typeInteractorMock.Object, _ruleInteractorLogMock.Object);

        // ACT
        var result = await interactor.GetRulesAsync();

        // ASSERT
        Assert.Equal(2, result.Count);
        Assert.Equal(2, result[0].Children!.Count);
        Assert.All(result[0].Children!, child => Assert.Equal(1, child.ParentNumber));
        Assert.NotNull(result[1].Children);
        Assert.Empty(result[1].Children!);
        _ruleDataAccessMock.Verify(r => r.GetAllChildRules(), Times.Once);
        _ruleDataAccessMock.Verify(r => r.GetRules(It.IsAny<int>()), Times.Never);
    }
}
