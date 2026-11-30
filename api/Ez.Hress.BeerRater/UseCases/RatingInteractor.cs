using Ez.Hress.BeerRater.Entities;
using Ez.Hress.Notifications.UseCases;
using Microsoft.Extensions.Logging;

namespace Ez.Hress.BeerRater.UseCases;

public class RatingInteractor
{
    public const int MinStars = 1;
    public const int MaxStars = 5;

    private readonly IBeerRatingDataAccess _ratingDataAccess;
    private readonly BeerInteractor _beerInteractor;
    private readonly SeasonInteractor _seasonInteractor;
    private readonly IBeerMemberDataAccess _memberDataAccess;
    private readonly NotificationInteractor _notificationInteractor;
    private readonly ILogger<RatingInteractor> _log;
    private readonly TimeSpan _notifyTimeout;

    public RatingInteractor(IBeerRatingDataAccess ratingDataAccess, BeerInteractor beerInteractor, SeasonInteractor seasonInteractor,
        IBeerMemberDataAccess memberDataAccess, NotificationInteractor notificationInteractor, ILogger<RatingInteractor> log, TimeSpan? notifyTimeout = null)
    {
        _ratingDataAccess = ratingDataAccess;
        _beerInteractor = beerInteractor;
        _seasonInteractor = seasonInteractor;
        _memberDataAccess = memberDataAccess;
        _notificationInteractor = notificationInteractor;
        _log = log;
        _notifyTimeout = notifyTimeout ?? TimeSpan.FromSeconds(5);
    }

    public async Task<Rating> SaveRatingAsync(string seasonID, string beerID, int userID, int stars)
    {
        _log.LogInformation("[{Class}.{Method}] User {UserID} rates beer '{BeerID}' in season '{SeasonID}' with {Stars} stars", nameof(RatingInteractor), nameof(SaveRatingAsync), userID, beerID, seasonID, stars);

        if (stars < MinStars || stars > MaxStars)
            throw new ArgumentOutOfRangeException(nameof(stars), stars, $"Stars must be a whole number from {MinStars} to {MaxStars}.");

        // Throws KeyNotFoundException for an unknown season and SeasonClosedException for a closed one.
        await _seasonInteractor.GetOpenSeasonAsync(seasonID);
        // Throws KeyNotFoundException for a beer that isn't in the season.
        var beer = await _beerInteractor.GetSeasonBeerAsync(seasonID, beerID);

        // One rating per user, per beer, per season: rating again replaces the earlier one.
        var now = DateTime.UtcNow;
        var existing = await _ratingDataAccess.GetRatingAsync(seasonID, beerID, userID);
        // Checked before saving. Two members rating an unrated beer at the same moment may both notify; that's accepted.
        var isFirstRating = existing == null
            && (await _ratingDataAccess.GetRatingsAsync(seasonID)).All(r => !string.Equals(r.BeerID, beerID, StringComparison.Ordinal));
        var rating = new Rating
        {
            SeasonID = seasonID,
            BeerID = beerID,
            UserID = userID,
            Stars = stars,
            Created = existing?.Created ?? now,
            Updated = now
        };

        await _ratingDataAccess.UpsertRatingAsync(rating);

        if (isFirstRating)
        {
            // Best effort: the rating is already saved, so a failing or slow notification is only logged.
            try
            {
                await NotifyFirstRatingAsync(beer, userID).WaitAsync(_notifyTimeout);
            }
            catch (Exception ex)
            {
                _log.LogError(ex, "[{Class}.{Method}] Failed to notify about the first rating of beer '{BeerID}'", nameof(RatingInteractor), nameof(SaveRatingAsync), beerID);
            }
        }

        return rating;
    }

    private async Task NotifyFirstRatingAsync(Beer beer, int userID)
    {
        // A missing name still sends the notification, just without it.
        string? username = null;
        try
        {
            username = await _memberDataAccess.GetUsernameAsync(userID);
        }
        catch (Exception ex)
        {
            _log.LogWarning(ex, "[{Class}.{Method}] Couldn't get the username of user {UserID}", nameof(RatingInteractor), nameof(NotifyFirstRatingAsync), userID);
        }

        await _notificationInteractor.NotifyBeerFirstRatedAsync(beer.ID, beer.Name, username, userID);
    }
}
