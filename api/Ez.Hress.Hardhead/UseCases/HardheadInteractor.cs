using Ez.Hress.Hardhead.Entities;
using Ez.Hress.Shared.Entities;
using Microsoft.Extensions.Logging;

namespace Ez.Hress.Hardhead.UseCases;

public class HardheadInteractor
{
    private readonly IHardheadDataAccess _hardheadDataAccess;
    private readonly ILogger<HardheadInteractor> _log;
    private readonly string _class = nameof(HardheadInteractor);
    public HardheadInteractor(IHardheadDataAccess hardheadDataAccess, ILogger<HardheadInteractor> log)
    {
        _hardheadDataAccess = hardheadDataAccess;
        _log = log;
    }

    public async Task<HardheadNight> GetHardheadAsync(int id, int? userID = null, bool includeDetails = false)
    {
        _log.LogInformation("[{Class}] Getting Hardhead '{ID}'", _class, id);
        var night = await _hardheadDataAccess.GetHardhead(id);
        if (includeDetails && night != null && night.ID > 0)
        {
            await EnrichHardheadsAsync(new List<HardheadNight> { night }, userID);
        }
        return night!;
    }

    public async Task<IList<HardheadNight>> GetHardheadsAsync(DateTime fromDate, int? userID = null)
    {
        _log.LogInformation("[{Class}] Getting all Hardheads from '{from}' until now", _class, fromDate);
        return await EnrichHardheadsAsync(await _hardheadDataAccess.GetHardheads(fromDate, DateTime.UtcNow.AddDays(-1)), userID);
    }

    public async Task<IList<HardheadNight>> GetHardheadsAsync(int parentID, int? userID = null, DateTime? date = null)
    {
        _log.LogInformation("[{Class}] Getting all Hardheads for parent '{ParentID}'", _class, parentID);
        return await EnrichHardheadsAsync(await _hardheadDataAccess.GetHardheads(parentID), userID, date);
    }

    public async Task<IList<HardheadNight>> GetHardheadsByMovieAsync(string nameAndActorFilter, int? userID = null)
    {
        _log.LogInformation("[{Class}] Getting all Hardheads by movie filter '{Filter}'", _class, nameAndActorFilter);
        return await EnrichHardheadsAsync(await _hardheadDataAccess.GetHardheadsByMovieFilterAsync(nameAndActorFilter), userID);
    }

    public async Task<IList<HardheadNight>> GetNextHardheadAsync(int? userID = null)
    {
        var list = await _hardheadDataAccess.GetHardheads(DateTime.UtcNow.AddDays(-1), DateTime.UtcNow.AddMonths(2));
        return await EnrichHardheadsAsync(list, userID);
    }

    public async Task<IList<HardheadNight>> GetHardheadsAsync(int userID, UserType type, int? currentUserID = null)
    {
        var idList = await _hardheadDataAccess.GetHardheadIDs(userID, type).ConfigureAwait(false);

        if (idList != null && idList.Any())
        {
            return await EnrichHardheadsAsync(await _hardheadDataAccess.GetHardheads(idList).ConfigureAwait(false), currentUserID);
        }
        return new List<HardheadNight>();
    }

    // Loads guests, ratings, and actions in batched calls so list and election pages don't make per-night API calls.
    private async Task<IList<HardheadNight>> EnrichHardheadsAsync(IList<HardheadNight> list, int? userID, DateTime? date = null)
    {
        if (list == null || list.Count == 0)
            return list ?? new List<HardheadNight>();

        await IncludeGuestsAsync(list);
        await IncludeRatingsAsync(list, userID, date);
        await IncludeActionsAsync(list, userID);
        return list;
    }

    private async Task IncludeGuestsAsync(IList<HardheadNight> list)
    {
        var guestsByNight = await _hardheadDataAccess.GetGuestsForHardheads(list.Select(n => n.ID).ToList())
            ?? new Dictionary<int, IList<UserBasicEntity>>();
        foreach (var night in list)
        {
            night.Guests = guestsByNight.TryGetValue(night.ID, out var guests) ? guests : new List<UserBasicEntity>();
        }
    }

    private async Task IncludeRatingsAsync(IList<HardheadNight> list, int? userID, DateTime? date = null)
    {
        var currentDate = date ?? DateTime.UtcNow;
        var myRatingIds = new List<int>();
        var avgRatingIds = new List<int>();

        foreach (var night in list)
        {
            if (IsCurrentRatingPeriod(night.Date, currentDate))
            {
                if (!userID.HasValue)
                    continue;

                var attended = night.Guests != null && night.Guests.Any(g => g.ID == userID.Value);
                if (attended)
                    myRatingIds.Add(night.ID);
                else
                    avgRatingIds.Add(night.ID);
            }
            else
            {
                avgRatingIds.Add(night.ID);
                if (userID.HasValue)
                    myRatingIds.Add(night.ID);
            }
        }

        Task<IDictionary<int, IDictionary<string, int>>> myRatingsTask = userID.HasValue && myRatingIds.Count > 0
            ? _hardheadDataAccess.GetMyRatingsForHardheadsAsync(myRatingIds, userID.Value)
            : Task.FromResult<IDictionary<int, IDictionary<string, int>>>(new Dictionary<int, IDictionary<string, int>>());

        Task<IDictionary<int, IDictionary<string, RatingInfo>>> avgRatingsTask = avgRatingIds.Count > 0
            ? _hardheadDataAccess.GetAverageRatingsForHardheadsAsync(avgRatingIds)
            : Task.FromResult<IDictionary<int, IDictionary<string, RatingInfo>>>(new Dictionary<int, IDictionary<string, RatingInfo>>());

        await Task.WhenAll(myRatingsTask, avgRatingsTask);

        var myRatingsByNight = myRatingsTask.Result ?? new Dictionary<int, IDictionary<string, int>>();
        var avgRatingsByNight = avgRatingsTask.Result ?? new Dictionary<int, IDictionary<string, RatingInfo>>();

        foreach (var night in list)
        {
            myRatingsByNight.TryGetValue(night.ID, out var myRating);
            avgRatingsByNight.TryGetValue(night.ID, out var avgRating);
            night.Ratings = BuildRatingEntity(night, userID, currentDate, night.Guests, myRating, avgRating);
        }
    }

    private async Task IncludeActionsAsync(IList<HardheadNight> list, int? userID)
    {
        if (!userID.HasValue)
            return;

        foreach (var night in list)
        {
            if (userID.Value == night.Host.ID || userID.Value == 2630)
            {
                night.Actions = await _hardheadDataAccess.GetActions(night.ID) ?? new List<ComponentEntity>();
            }
            else
            {
                night.Actions = new List<ComponentEntity>();
            }
        }
    }

    private static bool IsCurrentRatingPeriod(DateTime nightDate, DateTime currentDate)
    {
        return nightDate.Year == currentDate.Year || (currentDate.Month == 1 && nightDate.Year == currentDate.Year - 1);
    }

    private static RatingEntity? BuildRatingEntity(
        HardheadNight night,
        int? userID,
        DateTime currentDate,
        IList<UserBasicEntity>? guests,
        IDictionary<string, int>? myRating,
        IDictionary<string, RatingInfo>? avgRating)
    {
        var ratings = new RatingEntity
        {
            ID = night.ID,
            UserID = userID,
            Ratings = new List<RatingInfo>
            {
                new RatingInfo("Einkunn", "REP_C_RTNG"),
                new RatingInfo("Einkunn myndar", "REP_C_MRTNG")
            } // TODO Read from database GEN_TYPE table WHERE GroupType = 330
        };

        if (IsCurrentRatingPeriod(night.Date, currentDate))
        {
            if (!userID.HasValue)
                return null;

            if (guests != null && guests.Any(g => g.ID == userID.Value)) // User attended night
            {
                if (myRating != null)
                {
                    foreach (var rating in ratings.Ratings)
                    {
                        if (myRating.TryGetValue(rating.Code, out var currentMyRating))
                            rating.MyRating = currentMyRating;
                    }
                }
            }
            else // user is host or did not attend
            {
                ratings.Readonly = true;
                if (avgRating != null)
                {
                    foreach (var rating in ratings.Ratings)
                    {
                        if (avgRating.TryGetValue(rating.Code, out var ratingInfo))
                            rating.NumberOfRatings = ratingInfo.NumberOfRatings;
                    }
                }
            }
        }
        else
        {
            ratings.Readonly = true;

            if (avgRating != null)
            {
                foreach (var rating in ratings.Ratings)
                {
                    if (avgRating.TryGetValue(rating.Code, out var ratingInfo))
                    {
                        rating.NumberOfRatings = ratingInfo.NumberOfRatings;
                        rating.AverageRating = ratingInfo.AverageRating.HasValue
                            ? Math.Round(ratingInfo.AverageRating.Value, 1)
                            : ratingInfo.AverageRating;
                    }
                }
            }

            if (myRating != null)
            {
                foreach (var rating in ratings.Ratings)
                {
                    if (myRating.TryGetValue(rating.Code, out int currentMyRating))
                        rating.MyRating = currentMyRating;
                }
            }
        }

        return ratings;
    }

    public async Task SaveHardheadAsync(HardheadNight night, int userID)
    {
        night.Validate();

        var oldNight = await _hardheadDataAccess.GetHardhead(night.ID);
        if (oldNight.Date.Year != night.Date.Year || oldNight.Date.Month != night.Date.Month)
        {
            throw new ArgumentException("Ekki má breyta ári eða mánuði harðhausakvölds.", nameof(night));
        }

        // Null leaves the location as it is; empty or whitespace clears it.
        var location = night.Location?.Trim();
        if (location?.Length > HardheadNight.LocationMaxLength)
        {
            throw new ArgumentException($"Staðsetning má ekki vera lengri en {HardheadNight.LocationMaxLength} stafir.", nameof(night));
        }

        // The start time is the time part of Date; keep it to the minute.
        night.Date = new DateTime(night.Date.Year, night.Date.Month, night.Date.Day, night.Date.Hour, night.Date.Minute, 0, night.Date.Kind);

        // It's handled in the stored procedure to do nothing when description is empty.
        if (night.Description == oldNight.Description)
            night.Description = string.Empty;

        var changeDate = DateTime.UtcNow;
        night.Updated = changeDate;
        night.UpdatedBy = userID;

        if (!await _hardheadDataAccess.AlterHardhead(night))
            throw new SystemException("Saving failed");

        if (location != null && location != (oldNight.Location ?? string.Empty))
            await _hardheadDataAccess.SaveLocation(night.ID, location, userID, changeDate);

        if (night.NextHostID.HasValue && night.NextHostID.Value != night.Host.ID)
        {
            var tempDate = night.Date.AddMonths(1);
            var nextFirstDate = new DateTime(tempDate.Year, tempDate.Month, 1);
            var nextDate = new DateTime(tempDate.Year, tempDate.Month, DateTime.DaysInMonth(tempDate.Year, tempDate.Month));

            var nextHardheadList = await _hardheadDataAccess.GetHardheads(nextFirstDate, nextDate);

            if (nextHardheadList.Count == 0 && !await _hardheadDataAccess.CreateHardhead(night.NextHostID.Value, nextDate, userID, DateTime.UtcNow))
            {
                throw new SystemException("Creating new hardhead failed");
            }
        }
    }

    public async Task<IList<ComponentEntity>> GetActionsAsync(int hardheadID, int userID)
    {
        var actionsTask = _hardheadDataAccess.GetActions(hardheadID);
        var hardhead = await _hardheadDataAccess.GetHardhead(hardheadID).ConfigureAwait(false);
        if (userID == hardhead.Host.ID || userID == 2630)
        {
            return await actionsTask.ConfigureAwait(false);
        }

        return new List<ComponentEntity>();

        //Some ideas regarding implementation
        //To start with the only action will be change the hardhead
        //Future actions could be "I was there", "Tilnefna vonbrigði"...
    }

    public async Task<IList<UserBasicEntity>> GetGuestsAsync(int hardheadID)
    {
        return await _hardheadDataAccess.GetGuests(hardheadID);
    }

    public async Task<int> RemoveGuestAsync(int hardheadID, int guestID, int userID)
    {
        _log.LogInformation("[{Class}.{Method}] User '{UserID}' removing guest '{GuestID}' from Hardhead '{HardheadID}'", _class, nameof(RemoveGuestAsync), userID, guestID, hardheadID);
        return await _hardheadDataAccess.RemoveGuest(hardheadID, guestID);
    }

    public async Task<int> AddGuestAsync(int id, int guestId, int userId)
    {
        var night = await _hardheadDataAccess.GetHardhead(id);
        if (night.Host != null && night.Host.ID == guestId)
        {
            throw new ArgumentException("Geta ekki skráð gestgjafa sem gest.", nameof(guestId));
        }

        var list = await _hardheadDataAccess.GetGuests(id);

        if (list.Any(g => g.ID == guestId))
        {
            throw new SystemException("Guest already registered.");
        }

        return await _hardheadDataAccess.AddGuest(id, guestId, userId, DateTime.UtcNow);
    }

    public async Task<IList<YearEntity>> GetYearsAsync()
    {
        _log.LogInformation("[{Class}] Getting all Hardhead years", _class);
        return await _hardheadDataAccess.GetYears();
    }

    public async Task<IList<HardheadUserEntity>> GetUsersByYearAsync(int yearId, int minAttendance = 0)
    {
        _log.LogInformation("[{Class}] Getting users for year {yearId} with minimum attendance {minAttendance}", _class, yearId, minAttendance);
        var users = await _hardheadDataAccess.GetUsersByYear(yearId);

        if (minAttendance > 0)
        {
            users = users.Where(u => u.Attended >= minAttendance).ToList();
        }

        return users;
    }

    public async Task<RatingEntity?> GetRatingAsync(int ID, int? userID = null, DateTime? date = null)
    {
        var currentDate = date ?? DateTime.UtcNow;
        var night = await _hardheadDataAccess.GetHardhead(ID).ConfigureAwait(false);

        if (IsCurrentRatingPeriod(night.Date, currentDate))
        {
            if (!userID.HasValue)
                return null;

            var guests = await _hardheadDataAccess.GetGuests(ID);
            if (guests != null && guests.Any(g => g.ID == userID.Value))
            {
                var myRating = await _hardheadDataAccess.GetMyRatingAsync(ID, userID.Value).ConfigureAwait(false);
                return BuildRatingEntity(night, userID, currentDate, guests, myRating, null);
            }

            var avgRating = await _hardheadDataAccess.GetAverageRatingAsync(ID);
            return BuildRatingEntity(night, userID, currentDate, guests, null, avgRating);
        }

        var avgRatingsTask = _hardheadDataAccess.GetAverageRatingAsync(ID);
        Task<IDictionary<string, int>>? myRatingTask = userID.HasValue
            ? _hardheadDataAccess.GetMyRatingAsync(ID, userID.Value)
            : null;

        var avgRatings = await avgRatingsTask;
        var myRatings = myRatingTask != null ? await myRatingTask : null;
        return BuildRatingEntity(night, userID, currentDate, null, myRatings, avgRatings);
    }

    public async Task<bool> SaveRatingAsync(int id, int userId, string typeCode, int rating)
    {
        if (rating < 1 || rating > 5)
            throw new ArgumentException("Rating must be between 1 and 5.", nameof(rating));

        if (typeCode != "REP_C_RTNG" && typeCode != "REP_C_MRTNG")
            throw new ArgumentException("Unknown rating type.", nameof(typeCode));

        var existing = await _hardheadDataAccess.GetMyRatingAsync(id, userId).ConfigureAwait(false);

        if (existing.ContainsKey(typeCode))
        {
            var updated = await _hardheadDataAccess.UpdateRatingAsync(id, userId, typeCode, rating).ConfigureAwait(false);
            return updated == 1;
        }

        var guests = await _hardheadDataAccess.GetGuests(id).ConfigureAwait(false);
        if (guests == null || !guests.Any(g => g.ID == userId))
            return false;

        var inserted = await _hardheadDataAccess.InsertRatingAsync(id, userId, typeCode, rating).ConfigureAwait(false);
        return inserted == 1;
    }

}
