namespace Ez.Hress.BeerRater.UseCases;

// Members live in the shared Hress user store, not in BeerRater's own storage.
public interface IBeerMemberDataAccess
{
    // The member's username, or null if they aren't found.
    Task<string?> GetUsernameAsync(int userID);
}
