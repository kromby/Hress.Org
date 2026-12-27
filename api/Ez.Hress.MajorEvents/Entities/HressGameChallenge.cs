using Ez.Hress.Shared.Entities;
using System.Globalization;

namespace Ez.Hress.MajorEvents.Entities;

/// <summary>A competition held at the Hressleikur. The list only fills in the ID and the name.</summary>
public class HressGameChallenge : EntityBase<int>
{
    public string? Rules { get; set; }

    public IList<HressGameWinner> Winners { get; set; } = [];
}

public class HressGameWinner
{
    public int ID { get; set; }

    public int Year { get; set; }

    public int? Position { get; set; }

    public required UserBasicEntity User { get; init; }

    public decimal? Value { get; set; }

    /// <summary>What the value is measured in.</summary>
    public string? Unit { get; set; }

    /// <summary>The value and its unit, or null when there is no value. Decimals are always two, because 6,30 mín. is six and a half minutes.</summary>
    public string? Result => Value is null
        ? null
        : $"{Value.Value.ToString(Value.Value % 1 == 0 ? "0" : "0.00", CultureInfo.GetCultureInfo("is-IS"))} {Unit}".TrimEnd();
}
