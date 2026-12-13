using Ez.Hress.BeerRater.Entities;
using Microsoft.Extensions.Logging;

namespace Ez.Hress.BeerRater.UseCases;

// Lets beer admins correct a beer's details in the catalog.
public class BeerEditInteractor(IBeerDataAccess beerDataAccess, BeerAdmins admins, ILogger<BeerEditInteractor> log)
{
    public BeerPermissions GetPermissions(int userID)
    {
        log.LogInformation("[{Class}.{Method}] Getting beer permissions for user {UserID}", nameof(BeerEditInteractor), nameof(GetPermissions), userID);

        return new BeerPermissions { CanEditBeers = admins.IsAdmin(userID) };
    }

    // Throws UnauthorizedAccessException unless the user is a beer admin.
    public void EnsureCanEdit(int userID)
    {
        if (!admins.IsAdmin(userID))
        {
            log.LogWarning("[{Class}.{Method}] User {UserID} is not a beer admin", nameof(BeerEditInteractor), nameof(EnsureCanEdit), userID);
            throw new UnauthorizedAccessException("Only beer admins can edit beers.");
        }
    }

    // Replaces the beer's details. A null ImageID keeps the current photo.
    // ID, RegisteredBy and RegisteredAt never change, and nobody is notified.
    public async Task<Beer> UpdateAsync(string beerID, NewBeer newBeer, int userID)
    {
        log.LogInformation("[{Class}.{Method}] User {UserID} edits beer '{BeerID}'", nameof(BeerEditInteractor), nameof(UpdateAsync), userID, beerID);

        EnsureCanEdit(userID);

        var beers = await beerDataAccess.GetBeersAsync();
        var current = beers.FirstOrDefault(b => string.Equals(b.ID, beerID, StringComparison.Ordinal))
            ?? throw new KeyNotFoundException($"Beer '{beerID}' not found.");

        var validated = BeerValidation.Validate(newBeer);

        var duplicate = BeerValidation.FindDuplicate(beers, validated.Name, validated.Producer, excludeID: current.ID);
        if (duplicate != null)
        {
            throw new DuplicateBeerException(duplicate);
        }

        var updated = new Beer
        {
            ID = current.ID,
            Name = validated.Name,
            Producer = validated.Producer,
            Country = validated.Country,
            AlcoholPercentage = validated.AlcoholPercentage,
            VinbudinUrl = validated.VinbudinUrl,
            Style = validated.Style,
            Description = validated.Description,
            ImageID = validated.ImageID ?? current.ImageID,
            RegisteredBy = current.RegisteredBy,
            RegisteredAt = current.RegisteredAt
        };

        await beerDataAccess.UpdateBeerAsync(updated);
        return updated;
    }
}
