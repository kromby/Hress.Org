using Ez.Hress.BeerRater.Entities;

namespace Ez.Hress.BeerRater.UseCases;

// The field rules shared by creating and editing a beer.
public static class BeerValidation
{
    public const int MaxShortText = 100;
    public const int MaxUrl = 500;
    public const int MaxDescription = 2000;
    public const double MaxAlcohol = 20;

    // Returns a beer with the validated, trimmed fields set (blank optional fields become null).
    // ID, RegisteredBy and RegisteredAt are left for the caller. Throws ArgumentException on invalid input.
    public static Beer Validate(NewBeer newBeer)
    {
        ArgumentNullException.ThrowIfNull(newBeer);

        var name = Required(newBeer.Name, "Name", MaxShortText);
        var producer = Required(newBeer.Producer, "Producer", MaxShortText);
        var country = Required(newBeer.Country, "Country", MaxShortText);
        var style = Optional(newBeer.Style, "Style", MaxShortText);
        var description = Optional(newBeer.Description, "Description", MaxDescription);
        var url = Optional(newBeer.VinbudinUrl, "VinbudinUrl", MaxUrl);

        if (newBeer.AlcoholPercentage is not > 0 or > MaxAlcohol)
        {
            throw new ArgumentException($"AlcoholPercentage must be greater than 0 and at most {MaxAlcohol}.");
        }

        if (url != null && !(Uri.TryCreate(url, UriKind.Absolute, out var uri) && uri.Scheme == Uri.UriSchemeHttps))
        {
            throw new ArgumentException("VinbudinUrl must be an absolute https URL.");
        }

        return new Beer
        {
            Name = name,
            Producer = producer,
            Country = country,
            AlcoholPercentage = newBeer.AlcoholPercentage.Value,
            VinbudinUrl = url,
            Style = style,
            Description = description,
            ImageID = newBeer.ImageID
        };
    }

    // The first beer with the same normalized name and producer, skipping the beer with excludeID.
    public static Beer? FindDuplicate(IEnumerable<Beer> beers, string name, string producer, string? excludeID = null)
    {
        var normalizedName = BeerNames.Normalize(name);
        var normalizedProducer = BeerNames.Normalize(producer);
        return beers.FirstOrDefault(b =>
            (excludeID == null || !string.Equals(b.ID, excludeID, StringComparison.Ordinal)) &&
            BeerNames.Normalize(b.Name) == normalizedName &&
            BeerNames.Normalize(b.Producer) == normalizedProducer);
    }

    private static string Required(string? value, string field, int maxLength)
    {
        var trimmed = value?.Trim();
        if (string.IsNullOrEmpty(trimmed))
        {
            throw new ArgumentException($"{field} is required.");
        }

        return trimmed.Length > maxLength ? throw new ArgumentException($"{field} must be at most {maxLength} characters.") : trimmed;
    }

    private static string? Optional(string? value, string field, int maxLength)
    {
        var trimmed = value?.Trim();
        if (string.IsNullOrEmpty(trimmed))
        {
            return null;
        }

        return trimmed.Length > maxLength ? throw new ArgumentException($"{field} must be at most {maxLength} characters.") : trimmed;
    }
}
