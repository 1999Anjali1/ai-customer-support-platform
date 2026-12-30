using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SmartSupport.Api.Auth;
using SmartSupport.Application.Abstractions;

namespace SmartSupport.Api.Controllers;

public record McpKeyResponse(string Key, DateTime ExpiresAt);

/// <summary>Gives the logged-in customer a read-only key for another AI app. It is shown once and not stored.</summary>
[ApiController]
[Route("api/mcp-key")]
[Authorize(Roles = "Customer")]
public sealed class McpKeyController(IAppDbContext db, JwtTokenService tokens) : ControllerBase
{
    [HttpPost]
    public async Task<ActionResult<McpKeyResponse>> Create(CancellationToken ct)
    {
        var id = User.GetUserId();
        var user = await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == id, ct);
        if (user is null) return NotFound();

        var (key, expiresAt) = tokens.CreateMcpKey(user);
        return new McpKeyResponse(key, expiresAt);
    }
}
