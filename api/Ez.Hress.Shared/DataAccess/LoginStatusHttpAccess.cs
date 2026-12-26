using Ez.Hress.Shared.UseCases;
using System.Net.Http.Json;

namespace Ez.Hress.Shared.DataAccess;

/// <summary>Asks the auth service (Hress.Auth), which knows about logins that have been ended.</summary>
public class LoginStatusHttpAccess : ILoginStatusDataAccess
{
    private readonly HttpClient _httpClient;
    private readonly Uri _address;

    /// <param name="authServiceUrl">The auth service's own address, such as https://auth.hress.org.</param>
    public LoginStatusHttpAccess(HttpClient httpClient, Uri authServiceUrl)
    {
        _httpClient = httpClient;
        _address = new Uri(authServiceUrl, "/api/introspect");
    }

    public async Task<bool> IsActive(string token)
    {
        using var content = new FormUrlEncodedContent(new Dictionary<string, string> { ["token"] = token });
        using var response = await _httpClient.PostAsync(_address, content);
        response.EnsureSuccessStatusCode();
        var status = await response.Content.ReadFromJsonAsync<IntrospectResponse>();
        return status?.Active ?? throw new InvalidDataException("The auth service didn't say whether the token is active.");
    }

    private sealed record IntrospectResponse(bool? Active);
}
