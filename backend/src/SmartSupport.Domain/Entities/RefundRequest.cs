using SmartSupport.Domain.Common;
using SmartSupport.Domain.Enums;

namespace SmartSupport.Domain.Entities;

/// <summary>
/// A customer's request to get money back for a wrong charge.
/// The AI can only help the customer SUBMIT one. A human always decides.
/// </summary>
public class RefundRequest
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public required string Number { get; set; }

    public Guid CustomerAccountId { get; set; }
    public CustomerAccount? CustomerAccount { get; set; }
    public Guid BillId { get; set; }
    public Bill? Bill { get; set; }
    public Guid? ConversationId { get; set; }

    public decimal AmountQar { get; set; }
    public required string Reason { get; set; }
    public RefundStatus Status { get; private set; } = RefundStatus.PendingReview;

    public Guid? ReviewedByUserId { get; private set; }
    public User? ReviewedBy { get; set; }
    public string? ReviewNote { get; private set; }
    public DateTime? ReviewedAt { get; private set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public static RefundRequest Submit(
        CustomerAccount account, Bill bill, decimal amountQar, string reason, Guid? conversationId = null)
    {
        ArgumentNullException.ThrowIfNull(account);
        ArgumentNullException.ThrowIfNull(bill);

        if (bill.CustomerAccountId != account.Id)
            throw new DomainException("This bill does not belong to the customer.");
        if (string.IsNullOrWhiteSpace(reason))
            throw new DomainException("Please say what is wrong with the charge.");

        bill.OpenDispute(amountQar);

        var now = DateTime.UtcNow;
        var text = reason.Trim();
        return new RefundRequest
        {
            Number = $"RFD-{now:yyMMdd}-{Random.Shared.Next(1000, 9999)}",
            CustomerAccountId = account.Id,
            BillId = bill.Id,
            Bill = bill,
            ConversationId = conversationId,
            AmountQar = amountQar,
            Reason = text.Length > 1000 ? text[..1000] : text,
            CreatedAt = now
        };
    }

    /// <summary>Approved refunds become a credit on the customer's next bill.</summary>
    public void Approve(Guid reviewerId, string? note = null) => Decide(RefundStatus.Approved, reviewerId, note);

    public void Reject(Guid reviewerId, string? note)
    {
        if (string.IsNullOrWhiteSpace(note))
            throw new DomainException("Please give the customer a reason when you reject a refund.");
        Decide(RefundStatus.Rejected, reviewerId, note);
    }

    private void Decide(RefundStatus decision, Guid reviewerId, string? note)
    {
        if (Status != RefundStatus.PendingReview)
            throw new DomainException("This refund request has already been reviewed.");
        if (Bill is null)
            throw new InvalidOperationException("Load the bill before reviewing a refund request.");

        Bill.CloseDispute(approved: decision == RefundStatus.Approved);
        Status = decision;
        ReviewedByUserId = reviewerId;
        ReviewNote = string.IsNullOrWhiteSpace(note) ? null : note.Trim();
        ReviewedAt = DateTime.UtcNow;
    }
}
