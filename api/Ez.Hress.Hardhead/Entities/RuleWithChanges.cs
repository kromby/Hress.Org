using Ez.Hress.Shared.Entities;

namespace Ez.Hress.Hardhead.Entities;

/// <summary>
/// A current rule together with the changes proposed to it, as voted on in the yearly election.
/// </summary>
public class RuleWithChanges : EntityBase<int>
{
    public int ParentNumber { get; set; }
    public int Number { get; set; }
    public IList<RuleChange> Changes { get; set; } = new List<RuleChange>();
}
