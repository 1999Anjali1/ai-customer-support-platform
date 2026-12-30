using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SmartSupport.Api.Auth;
using SmartSupport.Application.Dtos;
using SmartSupport.Application.Memory;

namespace SmartSupport.Api.Controllers;

/// <summary>Lets customers see and delete what the AI remembers about them. Always the logged-in customer's own notes.</summary>
[ApiController]
[Route("api/memory")]
[Authorize(Roles = "Customer")]
public sealed class MemoryController(MemoryService memory) : ControllerBase
{
    [HttpGet]
    public Task<IReadOnlyList<MemoryNoteDto>> List(CancellationToken ct) => memory.RecallAsync(User.GetUserId(), ct: ct);

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Forget(Guid id, CancellationToken ct)
    {
        await memory.ForgetAsync(User.GetUserId(), id, ct);
        return NoContent();
    }

    [HttpDelete]
    public async Task<IActionResult> ForgetAll(CancellationToken ct)
    {
        await memory.ForgetAllAsync(User.GetUserId(), ct);
        return NoContent();
    }
}
