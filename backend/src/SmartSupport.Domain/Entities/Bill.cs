using SmartSupport.Domain.Common;
using SmartSupport.Domain.Enums;

namespace SmartSupport.Domain.Entities;

public class Bill
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid CustomerAccountId { get; set; }

    /// <summary>First day of the billing month.</summary>
    public DateOnly Period { get; set; }
    public decimal AmountQar { get; set; }
    public DateOnly DueDate { get; set; }
    public BillStatus Status { get; set; } = BillStatus.Unpaid;
    public DateTime? PaidAt { get; set; }

    /// <summary>Amount in the open refund request, waiting for a decision (0 = no open request).</summary>
    public decimal DisputedAmountQar { get; private set; }

    /// <summary>Total already approved as credit for this bill.</summary>
    public decimal CreditedAmountQar { get; private set; }

    /// <summary>The most a customer can still ask back on this bill.</summary>
    public decimal RefundableAmountQar => AmountQar - CreditedAmountQar;

    /// <summary>
    /// Help-centre policy: "While a dispute is open, the disputed amount does not count towards an overdue balance."
    /// </summary>
    public bool CountsAsOverdue =>
        Status == BillStatus.Overdue && AmountQar - DisputedAmountQar - CreditedAmountQar > 0;

    /// <summary>Checks the refund rules without changing anything.</summary>
    public void EnsureRefundAllowed(decimal amountQar)
    {
        if (amountQar <= 0)
            throw new DomainException("The refund amount must be greater than zero.");
        if (decimal.Round(amountQar, 2) != amountQar)
            throw new DomainException("The refund amount can have at most 2 decimals.");
        if (DisputedAmountQar > 0)
            throw new DomainException($"There is already an open refund request for the {Period:MMMM yyyy} bill.");
        if (RefundableAmountQar <= 0)
            throw new DomainException($"The {Period:MMMM yyyy} bill has already been fully credited.");
        if (amountQar > RefundableAmountQar)
            throw new DomainException(
                $"The amount is more than can be refunded on the {Period:MMMM yyyy} bill (maximum QAR {RefundableAmountQar:0.##}).");
    }

    internal void OpenDispute(decimal amountQar)
    {
        EnsureRefundAllowed(amountQar);
        DisputedAmountQar = amountQar;
    }

    internal void CloseDispute(bool approved)
    {
        if (approved) CreditedAmountQar += DisputedAmountQar;
        DisputedAmountQar = 0;
    }
}
