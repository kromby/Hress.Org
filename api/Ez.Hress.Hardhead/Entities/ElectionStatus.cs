namespace Ez.Hress.Hardhead.Entities;

public class ElectionStatus
{
    public DateTime? Start { get; init; }

    /// <summary>The moment voting closes. For an end date without a time that is midnight after that day.</summary>
    public DateTime? End { get; init; }

    public bool IsOpen { get; init; }
}
