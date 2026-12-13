using System.Globalization;

namespace Ez.Hress.BeerRater.Entities;

// The users allowed to edit beers, read from a comma-separated list of user IDs
// such as "2630,12". A missing or empty list means nobody is an admin.
public class BeerAdmins
{
    private readonly HashSet<int> _userIDs;

    public BeerAdmins(string? userIDs)
    {
        _userIDs = (userIDs ?? string.Empty)
            .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Select(entry => int.TryParse(entry, NumberStyles.Integer, CultureInfo.InvariantCulture, out var id) ? id : 0)
            .Where(id => id > 0)
            .ToHashSet();
    }

    public bool IsAdmin(int userID) => _userIDs.Contains(userID);
}
