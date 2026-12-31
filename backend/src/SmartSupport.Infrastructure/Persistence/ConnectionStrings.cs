using System.Data.Common;

namespace SmartSupport.Infrastructure.Persistence;

public static class ConnectionStrings
{
    /// <summary>
    /// Hosting services give the database address as a URL (postgresql://user:password@host/db?sslmode=require),
    /// but Npgsql needs "Host=…;Username=…". Other values are returned unchanged.
    /// </summary>
    public static string Normalize(string value)
    {
        value = value.Trim();
        if (!value.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase) &&
            !value.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase))
            return value;

        var uri = new Uri(value);
        var user = uri.UserInfo.Split(':', 2);
        var builder = new DbConnectionStringBuilder
        {
            ["Host"] = uri.Host,
            ["Port"] = uri.Port > 0 ? uri.Port : 5432,
            ["Database"] = Uri.UnescapeDataString(uri.AbsolutePath.TrimStart('/')),
            ["Username"] = Uri.UnescapeDataString(user[0])
        };
        if (user.Length > 1) builder["Password"] = Uri.UnescapeDataString(user[1]);

        foreach (var pair in uri.Query.TrimStart('?').Split('&', StringSplitOptions.RemoveEmptyEntries))
        {
            var parts = pair.Split('=', 2);
            if (parts is ["sslmode", var mode])
                builder["SSL Mode"] = mode.ToLowerInvariant() switch
                {
                    "disable" => "Disable",
                    "verify-ca" => "VerifyCA",
                    "verify-full" => "VerifyFull",
                    _ => "Require"
                };
        }

        return builder.ConnectionString;
    }
}
