using System.Security.Claims;
using System.Text;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;
using SmartSupport.Domain.Entities;

namespace SmartSupport.Api.Auth;

public sealed class JwtOptions
{
    public const string Section = "Jwt";

    public string Issuer { get; set; } = "SmartSupport";
    public string Audience { get; set; } = "SmartSupport.Web";

    /// <summary>Audience of the read-only MCP keys. Different from <see cref="Audience"/>, so neither works in the other's place.</summary>
    public string McpAudience { get; set; } = "SmartSupport.Mcp";

    public int McpKeyHours { get; set; } = 24;

    /// <summary>At least 32 characters. Set via environment variable Jwt__Key in production.</summary>
    public string Key { get; set; } = string.Empty;

    public int ExpiryMinutes { get; set; } = 480;

    public SymmetricSecurityKey SigningKey() => new(Encoding.UTF8.GetBytes(Key));

    public TokenValidationParameters Validation(string audience) => new()
    {
        ValidateIssuer = true,
        ValidIssuer = Issuer,
        ValidateAudience = true,
        ValidAudience = audience,
        ValidateIssuerSigningKey = true,
        IssuerSigningKey = SigningKey(),
        ValidateLifetime = true,
        ClockSkew = TimeSpan.FromMinutes(1),
        NameClaimType = AppClaims.Name,
        RoleClaimType = AppClaims.Role
    };
}

public sealed class JwtTokenService(IOptions<JwtOptions> options)
{
    private readonly JsonWebTokenHandler _handler = new();

    public (string Token, DateTime ExpiresAt) Create(User user)
    {
        var jwt = options.Value;
        var expires = DateTime.UtcNow.AddMinutes(jwt.ExpiryMinutes);

        var descriptor = new SecurityTokenDescriptor
        {
            Issuer = jwt.Issuer,
            Audience = jwt.Audience,
            Expires = expires,
            SigningCredentials = new SigningCredentials(jwt.SigningKey(), SecurityAlgorithms.HmacSha256),
            Claims = new Dictionary<string, object>
            {
                [AppClaims.UserId] = user.Id.ToString(),
                [AppClaims.Email] = user.Email,
                [AppClaims.Name] = user.FullName,
                [AppClaims.Role] = user.Role.ToString(),
                [AppClaims.Language] = user.PreferredLanguage
            }
        };

        return (_handler.CreateToken(descriptor), expires);
    }

    /// <summary>Read-only key for another AI app. Holds only the customer's id: no role, no email.</summary>
    public (string Key, DateTime ExpiresAt) CreateMcpKey(User customer)
    {
        var jwt = options.Value;
        var expires = DateTime.UtcNow.AddHours(jwt.McpKeyHours);
        var key = _handler.CreateToken(new SecurityTokenDescriptor
        {
            Issuer = jwt.Issuer,
            Audience = jwt.McpAudience,
            Expires = expires,
            SigningCredentials = new SigningCredentials(jwt.SigningKey(), SecurityAlgorithms.HmacSha256),
            Claims = new Dictionary<string, object> { [AppClaims.UserId] = customer.Id.ToString() }
        });
        return (key, expires);
    }
}

/// <summary>Short JWT claim names (we turn off .NET's legacy claim-type mapping).</summary>
public static class AppClaims
{
    public const string UserId = "sub";
    public const string Email = "email";
    public const string Name = "name";
    public const string Role = "role";
    public const string Language = "lang";
}

public static class ClaimsPrincipalExtensions
{
    public static Guid GetUserId(this ClaimsPrincipal user) =>
        Guid.TryParse(user.FindFirstValue(AppClaims.UserId), out var id)
            ? id
            : throw new UnauthorizedAccessException("Missing user id claim.");

    public static bool IsStaff(this ClaimsPrincipal user) =>
        user.IsInRole("Agent") || user.IsInRole("Admin");
}
