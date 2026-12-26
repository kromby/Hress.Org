namespace Ez.Hress.Shared.UseCases;

public interface ILoginStatusDataAccess
{
    /// <summary>Asks the auth service whether a token still works. Throws when it can't be asked or doesn't answer properly.</summary>
    Task<bool> IsActive(string token);
}
