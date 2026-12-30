using SmartSupport.Domain.Common;
using SmartSupport.Domain.Enums;

namespace SmartSupport.Domain.Entities;

/// <summary>
/// A change the AI has PREPARED but not made. It only runs when the logged-in customer
/// presses Confirm in the UI. The model has no tool that can confirm, so neither a mistake
/// nor a prompt injection can change an account.
/// </summary>
public class PendingAction
{
    public static readonly TimeSpan Lifetime = TimeSpan.FromMinutes(10);

    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ConversationId { get; set; }
    public Guid CustomerUserId { get; set; }

    public PendingActionType Type { get; set; }
    public PendingActionStatus Status { get; private set; } = PendingActionStatus.Pending;

    /// <summary>The exact values to apply, as JSON. Fixed when proposed, never sent back by the browser.</summary>
    public required string Payload { get; set; }

    // Written by our code from database values, not by the model, so the customer sees what will really happen.
    public required string SummaryEn { get; set; }
    public required string SummaryAr { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime ExpiresAt { get; set; }
    public DateTime? CompletedAt { get; private set; }

    public static PendingAction Propose(
        Conversation conversation, PendingActionType type, string payload, string summaryEn, string summaryAr, DateTime now) => new()
    {
        ConversationId = conversation.Id,
        CustomerUserId = conversation.CustomerUserId,
        Type = type,
        Payload = payload,
        SummaryEn = summaryEn,
        SummaryAr = summaryAr,
        CreatedAt = now,
        ExpiresAt = now + Lifetime
    };

    public bool IsOpen(DateTime now) => Status == PendingActionStatus.Pending && now < ExpiresAt;

    public void Confirm(DateTime now)
    {
        EnsureOpen(now);
        Complete(PendingActionStatus.Confirmed, now);
    }

    public void Cancel(DateTime now)
    {
        EnsureOpen(now);
        Complete(PendingActionStatus.Cancelled, now);
    }

    /// <summary>The customer confirmed, but a business rule no longer allows it.</summary>
    public void Fail(DateTime now)
    {
        EnsureOpen(now);
        Complete(PendingActionStatus.Failed, now);
    }

    /// <summary>A newer proposal in the same chat takes its place.</summary>
    public void Supersede(DateTime now)
    {
        if (Status == PendingActionStatus.Pending) Complete(PendingActionStatus.Superseded, now);
    }

    private void EnsureOpen(DateTime now)
    {
        if (Status != PendingActionStatus.Pending)
            throw new DomainException("This request has already been handled.");
        if (now >= ExpiresAt)
            throw new DomainException("This request has expired. Please ask again in the chat.");
    }

    private void Complete(PendingActionStatus status, DateTime now)
    {
        Status = status;
        CompletedAt = now;
    }
}
