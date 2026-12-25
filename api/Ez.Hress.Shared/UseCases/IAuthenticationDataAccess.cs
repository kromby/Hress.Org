namespace Ez.Hress.Shared.UseCases;

public interface IAuthenticationDataAccess
{
    Task<int> SaveMagicCode(int userID, string code, DateTime expires);
}
