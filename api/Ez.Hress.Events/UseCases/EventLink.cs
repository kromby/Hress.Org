using System.Text.RegularExpressions;

namespace Ez.Hress.Events.UseCases;

/// <summary>Turns the link a user typed into the one that is stored.</summary>
internal static partial class EventLink
{
    private const string InvalidLink = "Hlekkurinn er ekki gildur.";

    /// <summary>
    /// Keeps http(s) links and paths unchanged, makes links to hress.org relative and adds https:// when there is no scheme.
    /// </summary>
    /// <returns>The link to store, or null when the input is empty.</returns>
    /// <exception cref="ArgumentException">The link isn't a web address or a path on hress.org.</exception>
    public static string? Normalize(string? input)
    {
        var link = input?.Trim();
        if (string.IsNullOrEmpty(link))
            return null;

        // Browsers drop tabs and line breaks from links, which could turn a harmless-looking link into another one.
        if (link.Any(char.IsControl))
            throw new ArgumentException(InvalidLink);

        return link[0] == '/' ? RequireLocalPath(link) : NormalizeAddress(link);
    }

    private static string NormalizeAddress(string link)
    {
        var address = HasScheme(link) ? link : $"https://{link}";
        var match = WebAddress().Match(address);
        if (!match.Success || !Uri.TryCreate(address, UriKind.Absolute, out var uri))
            throw new ArgumentException(InvalidLink);

        return IsHress(uri.Host) ? ToLocalPath(match.Groups["rest"].Value) : address;
    }

    // "example.com:8080/x" is a host with a port, not a scheme.
    private static bool HasScheme(string link) => Scheme().IsMatch(link) && !HostWithPort().IsMatch(link);

    private static bool IsHress(string host) =>
        host.Equals("hress.org", StringComparison.OrdinalIgnoreCase) || host.Equals("www.hress.org", StringComparison.OrdinalIgnoreCase);

    private static string ToLocalPath(string rest) => RequireLocalPath(rest.StartsWith('/') ? rest : $"/{rest}");

    // Browsers read "//host" and "/\host" as links to another site.
    private static string RequireLocalPath(string path) =>
        path.Length > 1 && path[1] is ('/' or '\\') ? throw new ArgumentException(InvalidLink) : path;

    [GeneratedRegex(@"^[a-z][a-z0-9+.\-]*:", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex Scheme();

    [GeneratedRegex(@"^(localhost|[a-z0-9\-]+(\.[a-z0-9\-]+)+):[0-9]+([/?#]|$)", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex HostWithPort();

    [GeneratedRegex(@"^https?://[^/\\?#]+(?<rest>.*)$", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex WebAddress();
}
