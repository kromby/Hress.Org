using Ez.Hress.Shared.Entities;
using Ez.Hress.Shared.UseCases;
using Ez.Hress.UserProfile.Entities;
using Microsoft.Extensions.Logging;

namespace Ez.Hress.UserProfile.UseCases;

public class UserProfileInteractor
{
    private const int MaxBirthdays = 20;
    private const string HardheadRole = "US_L_HEAD";

    private readonly IUserProfileDataAccess _userDataAccess;
    private readonly IUserInteractor _userInteractor;
    private readonly ILogger<UserProfileInteractor> _log;

    public UserProfileInteractor(IUserProfileDataAccess userDataAccess, IUserInteractor userInteractor, ILogger<UserProfileInteractor> log)
    {
        _userDataAccess = userDataAccess;
        _userInteractor = userInteractor;
        _log = log;
    }

    public async Task<UserBasicEntity?> GetUserAsync(int userID)
    {
        return await _userDataAccess.GetUser(userID);
    }

    public async Task<IList<Birthday>> GetNextBirthdaysAsync(IReadOnlyCollection<string> roles, int count, DateOnly today)
    {
        // An empty role would give every user, not only those in a group.
        if (roles.Count == 0 || roles.Any(string.IsNullOrWhiteSpace))
            throw new ArgumentException("At least one role is required, and none can be empty.", nameof(roles));
        if (count is < 1 or > MaxBirthdays)
            throw new ArgumentException($"Count must be from 1 to {MaxBirthdays}.", nameof(count));

        _log.LogInformation("[{Class}.{Method}] roles: {Roles}, count: {Count}", nameof(UserProfileInteractor), nameof(GetNextBirthdaysAsync), string.Join(", ", roles), count);

        var users = new Dictionary<int, UserBasicEntity>();
        foreach (var role in roles.Distinct())
        {
            foreach (var user in await _userInteractor.GetUsers(role))
                users[user.ID] = user;
        }

        return (await GetKnownBirthdaysAsync())
            .Where(b => users.ContainsKey(b.Key))
            .Select(b => new Birthday(users[b.Key], b.Value))
            .OrderBy(b => Birthday.Next(b.Date, today))
            .ThenBy(b => b.User.Username)
            .Take(count)
            .ToList();
    }

    public async Task<MemberProfile?> GetProfileAsync(int userID)
    {
        _log.LogInformation("[{Class}.{Method}] userID: {UserID}", nameof(UserProfileInteractor), nameof(GetProfileAsync), userID);

        var user = await _userDataAccess.GetUser(userID);
        if (user == null)
            return null;

        var texts = await _userDataAccess.GetTexts(userID);
        string? Text(string code) => texts.TryGetValue(code, out var value) && !string.IsNullOrWhiteSpace(value) ? value.Trim() : null;

        var fullName = string.Join(" ", new[] { Text("TXT_FNAME"), Text("TXT_SNAME") }.Where(name => name != null));
        var birthdays = await GetKnownBirthdaysAsync();
        var hardheads = await _userInteractor.GetUsers(HardheadRole);
        var photoIds = await _userDataAccess.GetPhotoIds(userID);

        return new MemberProfile(user)
        {
            FullName = fullName.Length > 0 ? fullName : user.Name,
            Birthday = birthdays.TryGetValue(userID, out var birthday) ? birthday : null,
            Town = Text("TXT_CITY"),
            Motto = Text("TXT_MOTTO"),
            AboutMe = Text("TXT_DSCPRT"),
            Interests = Text("TXT_INTRST"),
            IsHardhead = hardheads.Any(hardhead => hardhead.ID == userID),
            Contacts = await _userDataAccess.GetContacts(userID),
            Photos = photoIds.Distinct()
                .Where(id => id != user.ProfilePhoto?.ID)
                .Select(id => new HrefEntity { ID = id, Href = $"/api/images/{id}/content" })
                .ToList()
        };
    }

    /// <summary>The old site stored a missing birthday as year 1.</summary>
    private async Task<Dictionary<int, DateOnly>> GetKnownBirthdaysAsync() =>
        (await _userDataAccess.GetBirthdays()).Where(b => b.Value.Year > 1).ToDictionary(b => b.Key, b => b.Value);

    public async Task<BalanceSheet> GetBalanceSheetAsync(int userID, bool includePaid = false)
    {
        _log.LogInformation("[{Class}] GetBalanceSheet", GetType().Name);

        var transactionTask = _userDataAccess.GetTransactions(userID, includePaid);

        var relations = await _userDataAccess.GetRelations(userID);
        var entity = new BalanceSheet() { UserID = userID };

        transactionTask.Wait();
        entity.Transactions = transactionTask.Result;

        foreach (var relation in relations)
        {                
            var transactions = await _userDataAccess.GetTransactions(relation.RelatedUser.ID, includePaid);
            entity.Transactions = entity.Transactions.Union(transactions).ToList();
        }

        if (entity.Transactions.Count > 0)
        {
            entity.Transactions = entity.Transactions.OrderBy(t => t.Inserted).ToList();
            entity.Balance = entity.Transactions.Where(t => t.Deleted == null).Sum(t => t.Amount);
        }

        return entity;
    }

    public async Task<Lookup?> GetLookupAsync(int id)
    {
        _log.LogInformation("[{Class}] GetLookup id: {id}", GetType().Name, id);
        return await _userDataAccess.GetLookup(id);
    }

    public async Task<Lookup?> GetLookupByUserAndTypeAsync(int userId, int typeId)
    {
        _log.LogInformation("[{Class}] GetLookupByUserAndType userId: {userId}, typeId: {typeId}", GetType().Name, userId, typeId);
        return await _userDataAccess.GetLookupByUserAndType(userId, typeId);
    }

    public async Task<int> CreateLookupAsync(Lookup lookup)
    {
        _log.LogInformation("[{Class}] CreateLookup UserId: {UserId}, TypeId: {TypeId}, ValueId: {ValueId}", 
            GetType().Name, lookup.UserId, lookup.TypeId, lookup.ValueId);

        if (lookup.Inserted == default(DateTime))
        {
            lookup.Inserted = DateTime.UtcNow;
        }

        return await _userDataAccess.CreateLookup(lookup);
    }

    public async Task<int> UpdateLookupAsync(Lookup lookup)
    {
        _log.LogInformation("[{Class}] UpdateLookup Id: {Id}, UserId: {UserId}, TypeId: {TypeId}, ValueId: {ValueId}", 
            GetType().Name, lookup.ID, lookup.UserId, lookup.TypeId, lookup.ValueId);

        if (!lookup.UpdatedBy.HasValue && lookup.InsertedBy > 0)
        {
            lookup.UpdatedBy = lookup.InsertedBy;
        }

        return await _userDataAccess.UpdateLookup(lookup);
    }

    public async Task<int> DeleteLookupAsync(int id, int deletedBy)
    {
        _log.LogInformation("[{Class}] DeleteLookup Id: {Id}, DeletedBy: {DeletedBy}", 
            GetType().Name, id, deletedBy);

        return await _userDataAccess.DeleteLookup(id, deletedBy);
    }
}
