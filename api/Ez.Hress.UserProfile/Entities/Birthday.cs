using Ez.Hress.Shared.Entities;

namespace Ez.Hress.UserProfile.Entities;

public record Birthday(UserBasicEntity User, DateOnly Date)
{
    /// <summary>The first birthday on or after <paramref name="today"/>. 29 February counts as the 28th in other years.</summary>
    public static DateOnly Next(DateOnly born, DateOnly today)
    {
        var thisYear = born.AddYears(today.Year - born.Year);
        return thisYear >= today ? thisYear : born.AddYears(today.Year + 1 - born.Year);
    }
}
