namespace Ez.Hress.BeerRater.Entities;

public class Season
{
    public string ID { get; set; } = string.Empty;

    public string Name { get; set; } = string.Empty;

    // ID in the shared gen_Type table (SQL), e.g. "Jólabjór". Seasons of the same type are
    // compared year to year.
    public int? TypeID { get; set; }

    // The type's name, e.g. "Jólabjór". Not stored: read from gen_Type for the current season only.
    public string? TypeName { get; set; }

    public DateTime StartDate { get; set; }

    public DateTime? EndDate { get; set; }

    public bool IsOpen => EndDate == null;
}
