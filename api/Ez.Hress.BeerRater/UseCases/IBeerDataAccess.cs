using Ez.Hress.BeerRater.Entities;

namespace Ez.Hress.BeerRater.UseCases;

public interface IBeerDataAccess
{
    Task<IList<Beer>> GetBeersAsync();

    // Throws InvalidOperationException if a beer with that ID already exists.
    Task AddBeerAsync(Beer beer);

    // Replaces every field of an existing beer; a null optional field is removed.
    // Throws KeyNotFoundException if no beer with that ID exists.
    Task UpdateBeerAsync(Beer beer);
}
