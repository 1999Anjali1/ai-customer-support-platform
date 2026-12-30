using System.Threading.RateLimiting;
using Microsoft.AspNetCore.RateLimiting;
using ModelContextProtocol.Protocol;
using SmartSupport.Api.Auth;

namespace SmartSupport.Api.Mcp;

/// <summary>
/// MCP server at /mcp: lets other AI apps (Claude Desktop, IDEs, …) read ONE customer's data, with that customer's key.
/// It has its own authentication scheme: an MCP key doesn't work on the REST API or the chat, and a normal login token
/// doesn't work here. So a connected app can never press Confirm, whatever it is told to do.
/// </summary>
public static class McpSetup
{
    public const string Path = "/mcp";
    public const string Scheme = "Mcp";
    private const string Policy = "mcp-key";
    private const string Limiter = "mcp";

    public static IServiceCollection AddCustomerMcpServer(this IServiceCollection services)
    {
        services.AddHttpContextAccessor();
        services.AddAuthorizationBuilder()
            .AddPolicy(Policy, p => p.AddAuthenticationSchemes(Scheme).RequireAuthenticatedUser());

        // A connected AI can call tools in a loop, so the limit is per customer.
        services.Configure<RateLimiterOptions>(o => o.AddPolicy(Limiter, context =>
            RateLimitPartition.GetFixedWindowLimiter(
                context.User.FindFirst(AppClaims.UserId)?.Value ?? "anonymous",
                _ => new FixedWindowRateLimiterOptions { PermitLimit = 60, Window = TimeSpan.FromMinutes(1) })));

        services.AddMcpServer(o =>
            {
                o.ServerInfo = new Implementation { Name = "smartsupport", Title = "SmartSupport – Sahab Telecom", Version = "1.0.0" };
                o.ServerInstructions =
                    "Read-only access to one Sahab Telecom customer: plan, usage, bills, tickets, refund requests and help articles. " +
                    "Nothing can be changed here. To change something, the customer must use the SmartSupport chat.";
            })
            .WithHttpTransport() // stateless by default: no sessions to keep, so it also works behind a load balancer
            .WithTools<CustomerTools>();

        return services;
    }

    public static void MapCustomerMcpServer(this WebApplication app) =>
        app.MapMcp(Path).RequireAuthorization(Policy).RequireRateLimiting(Limiter);
}
