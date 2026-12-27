using Ez.Hress.Shared.Entities;
using System.Globalization;

namespace Ez.Hress.MajorEvents.Entities;

/// <summary>A visit to one of the state liquor stores.</summary>
public class Mission : EntityBase<int>
{
    public int Number { get; set; }

    public string? Location { get; set; }

    public DateTime Date { get; set; }

    public string DateString => FormatDate(Date);

    public int CommentCount { get; set; }

    /// <summary>Whole stars out of 10, or 0 when nobody has rated the visit.</summary>
    public int AverageRating { get; set; }

    internal static string FormatDate(DateTime date) => date.ToString("d. MMMM yyyy", CultureInfo.GetCultureInfo("is-IS"));
}
