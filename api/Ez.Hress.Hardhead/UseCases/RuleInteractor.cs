using Ez.Hress.Hardhead.Entities;
using Ez.Hress.Shared.UseCases;
using Microsoft.Extensions.Logging;

namespace Ez.Hress.Hardhead.UseCases;

public class RuleInteractor
{
    private readonly IRuleDataAccess _ruleDataAccess;
    private readonly IRuleChangeDataAccess _ruleChangeDataAccess;
    private readonly ITypeInteractor _typeInteractor;
    private readonly ILogger<RuleInteractor> _logger;
    private readonly string _className;

    public RuleInteractor(IRuleDataAccess ruleDataAccess, IRuleChangeDataAccess ruleChangeDataAccess, ITypeInteractor typeInteractor, ILogger<RuleInteractor> logger)
    {
        _ruleDataAccess = ruleDataAccess;
        _ruleChangeDataAccess = ruleChangeDataAccess;
        _typeInteractor = typeInteractor;
        _logger = logger;
        _className = nameof(RuleInteractor);
    }

    public async Task<int> SubmitRuleChangeAsync(RuleChange ruleChange)
    {
        string method = nameof(SubmitRuleChangeAsync);
        if (ruleChange == null)
            throw new ArgumentNullException(nameof(ruleChange));

        ruleChange.Validate();
        ruleChange.Inserted = DateTime.UtcNow;

        _logger.LogInformation("[{Class}.{Method}] Rule type: '{typeID}' category: {categoryID}", _className, method, ruleChange.TypeID, ruleChange.RuleCategoryID);

        var result = await _ruleChangeDataAccess.SaveRuleChange(ruleChange);
        return result;
    }

    public async Task<IList<RuleChange>> GetRuleChangesAsync(int typeID)
    {
        string method = nameof(GetRuleChangesAsync);
        _logger.LogInformation("[{Class}.{Method}] Getting rule changes.", _className, method);

        var allRuleChanges = await _ruleChangeDataAccess.GetRuleChanges();
        IList<RuleChange> filteredChanges = allRuleChanges.Where(c => c.TypeID == Enum.Parse<RuleChangeType>(typeID.ToString())).ToList();

        foreach(var entity in filteredChanges)
        {
            var type = await _typeInteractor.GetEzType((int)entity.TypeID);
            entity.TypeName = type.Name;
        }

        return filteredChanges;
    }

    public async Task<IList<RuleChange>> GetRuleChangesAsync()
    {
        string method = nameof(GetRuleChangesAsync);
        _logger.LogInformation("[{Class}.{Method}] Getting rule changes.", _className, method);

        var allRuleChanges = await _ruleChangeDataAccess.GetRuleChanges();

        foreach (var entity in allRuleChanges)
        {
            var type = await _typeInteractor.GetEzType((int)entity.TypeID);
            entity.TypeName = type.Name;
        }

        return allRuleChanges;
    }

    public async Task<IList<RuleChange>> GetRuleChangesByRuleAsync(int ruleID)
    {
        string method = nameof(GetRuleChangesAsync);
        _logger.LogInformation("[{Class}.{Method}] Getting rule changes ruleID: {RuleID}", _className, method, ruleID);

        var allRuleChanges = await _ruleChangeDataAccess.GetRuleChanges();
        IList<RuleChange> filteredChanges = allRuleChanges.Where(c => c.RuleID == ruleID).ToList();

        foreach (var entity in filteredChanges)
        {
            var type = await _typeInteractor.GetEzType((int)entity.TypeID);
            entity.TypeName = type.Name;
        }

        return filteredChanges;
    }

    /// <summary>
    /// Gets every current rule that has proposed updates or deletions, with those changes attached,
    /// ordered by chapter and then by rule. Rules without proposed changes are left out.
    /// </summary>
    public async Task<IList<RuleWithChanges>> GetRulesWithChangesAsync()
    {
        string method = nameof(GetRulesWithChangesAsync);
        _logger.LogInformation("[{Class}.{Method}] Getting rules with changes.", _className, method);

        var allRuleChanges = await _ruleChangeDataAccess.GetRuleChanges();
        var changesByRule = allRuleChanges
            .Where(c => c.RuleID.HasValue && (c.TypeID == RuleChangeType.Update || c.TypeID == RuleChangeType.Delete))
            .GroupBy(c => c.RuleID!.Value)
            .ToDictionary(g => g.Key, g => g.OrderBy(c => c.Inserted).ToList());

        var result = new List<RuleWithChanges>();
        if (changesByRule.Count == 0)
            return result;

        var typeNames = new Dictionary<RuleChangeType, string?>();
        foreach (var change in changesByRule.Values.SelectMany(c => c))
        {
            if (!typeNames.TryGetValue(change.TypeID, out var typeName))
            {
                var type = await _typeInteractor.GetEzType((int)change.TypeID);
                typeName = type.Name;
                typeNames[change.TypeID] = typeName;
            }
            change.TypeName = typeName;
        }

        var parents = await _ruleDataAccess.GetRules();
        foreach (var parent in parents)
        {
            var children = await _ruleDataAccess.GetRules(parent.ID);
            foreach (var child in children)
            {
                if (!changesByRule.TryGetValue(child.ID, out var changes))
                    continue;

                result.Add(new RuleWithChanges
                {
                    ID = child.ID,
                    Name = child.Name,
                    Inserted = child.Inserted,
                    ParentNumber = child.ParentNumber,
                    Number = child.Number,
                    Changes = changes
                });
            }
        }

        return result;
    }

    public async Task<IList<RuleParent>> GetRulesAsync()
    {
        var parents = await _ruleDataAccess.GetRules();
        if (parents.Count == 0)
            return parents;

        var childrenByParent = await _ruleDataAccess.GetAllChildRules()
            ?? new Dictionary<int, IList<RuleChild>>();

        foreach (var parent in parents)
        {
            if (childrenByParent.TryGetValue(parent.ID, out var children))
            {
                foreach (var child in children)
                {
                    child.ParentNumber = parent.Number;
                }
                parent.Children = children;
            }
            else
            {
                parent.Children = new List<RuleChild>();
            }
        }

        return parents;
    }

    public async Task<IList<RuleChild>> GetRulesAsync(int parentID)
    {
        if (parentID < 1)
            throw new ArgumentException("Value can not be zero or negative.", nameof(parentID));

        var list = await _ruleDataAccess.GetRules(parentID);

        foreach (var rule in list)
        {
            rule.ChangeCount = await _ruleChangeDataAccess.GetRuleChangeCount(rule.ID);
        }

        return list;
    }
}
