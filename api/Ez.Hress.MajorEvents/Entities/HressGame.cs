using Ez.Hress.Shared.Entities;

namespace Ez.Hress.MajorEvents.Entities;

/// <summary>One year's Hressleikur. The list only fills in the ID and the number.</summary>
public class HressGame : EntityBase<int>
{
    /// <summary>The year.</summary>
    public int Number { get; set; }

    public string? Location { get; set; }

    public string? Weather { get; set; }

    public int? GuestCount { get; set; }

    public IList<HressGameAlbum> Albums { get; set; } = [];
}

public class HressGameAlbum
{
    public int ID { get; set; }

    public required string Name { get; init; }
}
