using Ez.Hress.Hardhead.Entities;
using Ez.Hress.Shared.Entities;
using Ez.Hress.Shared.UseCases;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using System.Globalization;

namespace Ez.Hress.Hardhead.UseCases;

public class HardheadElectionInteractor
{
    private readonly ElectionInteractor _electionInteractor;
    private readonly IHardheadDataAccess _hardheadDataAccess;
    private readonly IAwardDataAccess _awardDataAccess;
    private readonly IRuleChangeDataAccess _ruleChangeDataAccess;
    private readonly AwardNominationInteractor _nominationInteractor;
    private readonly ILogger<HardheadElectionInteractor> _log;
    private readonly IConfiguration _config;
    private readonly TimeProvider _timeProvider;

    private const string StartKey = "Hress.Monthly.REP_HEAD.ElectionStart";
    private const string EndKey = "Hress.Monthly.REP_HEAD.ElectionEnd";
    private const string DateFormat = "yyyy-MM-dd";
    private const string DateTimeFormat = "yyyy-MM-dd HH:mm";

    // Moðhaus ársins and Stallone ársins
    private static readonly int[] NominationAwardIDs = [360, 5284];

    public HardheadElectionInteractor(IAwardDataAccess awardDataAccess, IHardheadDataAccess hardheadDataAccess, ElectionInteractor electionInteractor, IRuleChangeDataAccess ruleChangeDataAccess, AwardNominationInteractor nominationInteractor, IConfiguration config, ILogger<HardheadElectionInteractor> log, TimeProvider? timeProvider = null)
    {
        _ruleChangeDataAccess = ruleChangeDataAccess;
        _nominationInteractor = nominationInteractor;
        _awardDataAccess= awardDataAccess;
        _electionInteractor = electionInteractor;
        _hardheadDataAccess= hardheadDataAccess;
        _config = config;
        _log = log;
        _timeProvider = timeProvider ?? TimeProvider.System;
    }

    public ElectionStatus GetStatus()
    {
        var start = GetConfigDate(StartKey, false);
        var end = GetConfigDate(EndKey, true);
        var now = _timeProvider.GetUtcNow().UtcDateTime;

        return new ElectionStatus { Start = start, End = end, IsOpen = start <= now && now < end };
    }

    // Icelandic time is UTC all year. An end date without a time includes that whole day.
    private DateTime? GetConfigDate(string key, bool isEnd)
    {
        var value = _config[key]?.Trim();
        const DateTimeStyles styles = DateTimeStyles.AssumeUniversal | DateTimeStyles.AdjustToUniversal;

        if (DateTime.TryParseExact(value, DateFormat, CultureInfo.InvariantCulture, styles, out var date))
            return isEnd ? date.AddDays(1) : date;

        if (DateTime.TryParseExact(value, DateTimeFormat, CultureInfo.InvariantCulture, styles, out var dateTime))
            return dateTime;

        _log.LogError("[{Class}.{Method}] Config {Key} is missing or invalid: '{Value}'", nameof(HardheadElectionInteractor), nameof(GetConfigDate), key, value);
        return null;
    }

    // Without a valid end date voting is not blocked.
    private void ThrowIfEnded()
    {
        if (_timeProvider.GetUtcNow().UtcDateTime >= GetConfigDate(EndKey, true))
            throw new ElectionClosedException();
    }

    public async Task<Award?> CheckAccessAsync(int userID)
    {
        _log.LogInformation("[{Method}] Checking access for user: {userID}", nameof(CheckAccessAsync), userID);
        ThrowIfEnded();

        _ = int.TryParse(_config["Hress.Monthly.REP_HEAD.AppsForVoter"], out int requiredNightCount);
        _ = int.TryParse(_config["Hress.Monthly.REP_HEAD.AppsForCenturionVoter"], out int requiredNightCountForCenturion);
        _ = int.TryParse(_config["Hress.Monthly.REP_HEAD.TwentyYearID"], out int twentyYearOldID);
        if (!int.TryParse(_config["Hress.Monthly.REP_HEAD.Year"], out int votingYearID))
        {
            _log.LogError("Can't read Election YEAR from config");
            throw new SystemException("Can't read Election YEAR from config");
        }

        var awardListTask = _awardDataAccess.GetAwards(null);
        var userList = await _hardheadDataAccess.GetHardheadUsers(votingYearID);            
        var user = userList.Where(u => u.ID == userID).FirstOrDefault();

        if (user == null)
            return null;
          
        var voter = await _electionInteractor.GetVoterAsync(userID);

        if (voter == null || voter.LastElectionID == votingYearID)
            return null;

        int lastStepID = voter.LastStepID ?? 0;

        awardListTask.Wait();
        var awardList = awardListTask.Result;

        awardList.First(a => a.ID == 361).Href = $"/api/hardhead?parentID={votingYearID}";
        awardList.First(a => a.ID == 362).Href = $"/api/hardhead?parentID={votingYearID}";
        awardList.First(a => a.ID == 364).Href = $"/api/hardhead/{votingYearID}/users?minAttendance=8";

        if (user.Attended >= requiredNightCount)
        {
            return await GetNextElectionStepAsync(userID, lastStepID, twentyYearOldID, awardList);
        }

        // skipcq: CS-R1039
        if (user.Attended >= requiredNightCountForCenturion)
        {
            // TODO: Check if voter is Centurion
            // skipcq: CS-R1039
            if (userID == 2665 || userID == 2637 || userID == 2635 || userID == 2638 || userID == 2663 || userID == 2763 || userID == 2668 || userID == 2632)
            {
                return await GetNextElectionStepAsync(userID, lastStepID, twentyYearOldID, awardList);
            }
        }
        
        return awardList.Where(a => (a.ID == 361 || a.ID == 362) && a.ID > voter.LastStepID).FirstOrDefault();
    }

    private async Task<Award?> GetNextElectionStepAsync(int userID, int lastStepID, int twentyYearOldID, IList<Award> awardList)
    {
        var steps = new List<Award>
        {
            new() { ID = 50, Name = "Bolastærð", Href = "/api/types?parentId=226" },
        };

        // Only offer the rule steps when there is something to vote on,
        // otherwise the voter is stuck on an empty page.
        if (lastStepID < 101)
        {
            var ruleChanges = await _ruleChangeDataAccess.GetRuleChanges();

            if (ruleChanges.Any(c => c.TypeID == RuleChangeType.Create))
                steps.Add(new Award() { ID = 100, Name = "Nýjar reglur" });

            // Matches the rules shown on the "Reglubreytingar" page: existing rules with an update or delete proposal.
            if (ruleChanges.Any(c => c.RuleID.HasValue && (c.TypeID == RuleChangeType.Update || c.TypeID == RuleChangeType.Delete)))
                steps.Add(new Award() { ID = 101, Name = "Reglubreytingar" });
        }

        steps.Add(new Award() { ID = 102, Name = "Mynd á uppgjörskvöld", Href = $"/api/hardhead?parentID={twentyYearOldID}" });

        foreach (var step in steps.Concat(awardList).Where(a => a.ID != 363 && a.ID > lastStepID))
        {
            // Nomination based awards have nothing to vote on without nominations.
            if (NominationAwardIDs.Contains(step.ID))
            {
                var nominations = await _nominationInteractor.GetNominationsAsync(step.ID, userID);
                if (nominations.Count == 0)
                    continue;
            }

            return step;
        }

        return null;
    }

    public async Task SaveVoterAsync(int userID, int electionID)
    {
        ThrowIfEnded();
        await SaveLastStepAsync(userID, electionID);
    }

    // No end check, so a vote saved just before the end also gets its step saved.
    private async Task SaveLastStepAsync(int userID, int electionID)
    {
        var voter = new VoterEntity()
        {
            ID = userID,
            LastStepID = electionID
        };
        await _electionInteractor.SaveVoterAsync(voter);
    }

    public async Task<bool> SaveVoteAsync(VoteEntity entity, int userID)
    {
        if (entity == null)
            throw new ArgumentException("Entity is missing.", nameof(entity));

        entity.Validate();
        ThrowIfEnded();

        var result = await _electionInteractor.SaveVoteAsync(entity);
        if (!result)
            return result;

        await SaveLastStepAsync(userID, entity.StepID);

        return result;
    }

    public async Task<int> SaveVotesAsync(IList<VoteEntity> list, int stepID, int userID)
    {
        if (list == null || list.Count == 0)
            throw new ArgumentException("Entity is missing.", nameof(list));

        ThrowIfEnded();

        int result = 0;
        foreach (var vote in list)
        {
            vote.StepID = stepID;
            vote.Validate();

            if(await _electionInteractor.SaveVoteAsync(vote))
                result++;
        }

        if (result == 0)
            return 0;

        await SaveLastStepAsync(userID, stepID);

        return result;
    }
}
