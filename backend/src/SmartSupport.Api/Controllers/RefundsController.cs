using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SmartSupport.Api.Auth;
using SmartSupport.Application.Actions;
using SmartSupport.Application.Dtos;
using SmartSupport.Application.Refunds;
using SmartSupport.Domain.Enums;

namespace SmartSupport.Api.Controllers;

public record ReviewRefundRequest(string? Note);

[ApiController]
[Route("api/refunds")]
[Authorize]
public sealed class RefundsController(RefundService refunds) : ControllerBase
{
    [HttpGet("mine")]
    [Authorize(Roles = "Customer")]
    public Task<IReadOnlyList<RefundDto>> Mine(CancellationToken ct) => refunds.ListForCustomerAsync(User.GetUserId(), ct);

    [HttpGet]
    [Authorize(Roles = "Agent,Admin")]
    public Task<IReadOnlyList<RefundDto>> All([FromQuery] RefundStatus? status, CancellationToken ct) => refunds.ListAllAsync(status, ct);

    [HttpPost("{id:guid}/approve")]
    [Authorize(Roles = "Agent,Admin")]
    public async Task<IActionResult> Approve(Guid id, ReviewRefundRequest request, CancellationToken ct)
    {
        await refunds.ApproveAsync(id, User.GetUserId(), request.Note, ct);
        return NoContent();
    }

    [HttpPost("{id:guid}/reject")]
    [Authorize(Roles = "Agent,Admin")]
    public async Task<IActionResult> Reject(Guid id, ReviewRefundRequest request, CancellationToken ct)
    {
        await refunds.RejectAsync(id, User.GetUserId(), request.Note, ct);
        return NoContent();
    }
}

/// <summary>The Confirm and Cancel buttons. Customers only: this is the one place an AI proposal can become a real change.</summary>
[ApiController]
[Route("api/actions")]
[Authorize(Roles = "Customer")]
public sealed class ActionsController(PendingActionService actions) : ControllerBase
{
    [HttpGet("open")]
    public async Task<ActionResult<PendingActionDto>> Open([FromQuery] Guid conversationId, CancellationToken ct)
    {
        var action = await actions.GetOpenAsync(conversationId, User.GetUserId(), ct);
        if (action is null) return NoContent();
        return action;
    }

    [HttpPost("{id:guid}/confirm")]
    public Task<PendingActionDto> Confirm(Guid id, CancellationToken ct) => actions.ConfirmAsync(id, User.GetUserId(), ct);

    [HttpPost("{id:guid}/cancel")]
    public Task<PendingActionDto> Cancel(Guid id, CancellationToken ct) => actions.CancelAsync(id, User.GetUserId(), ct);
}
