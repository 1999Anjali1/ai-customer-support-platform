using System.Globalization;
using SmartSupport.Domain.Common;
using SmartSupport.Domain.Enums;

namespace SmartSupport.Domain.Entities;

/// <summary>A telecom subscriber account (one mobile line).</summary>
public class CustomerAccount
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public required string AccountNumber { get; set; }
    public required string MobileNumber { get; set; }
    public required string FullName { get; set; }

    public Guid PlanId { get; set; }
    public Plan Plan { get; set; } = null!;

    public decimal DataUsedGb { get; set; }
    public bool IsRoamingEnabled { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public List<Bill> Bills { get; set; } = [];

    public bool HasOverdueBills => Bills.Any(b => b.CountsAsOverdue);

    /// <summary>Names the exact month and amount, so the AI repeats a fact instead of guessing which bill is overdue.</summary>
    private string DescribeOverdueBills() => string.Join(", ", Bills
        .Where(b => b.CountsAsOverdue)
        .OrderBy(b => b.Period)
        .Select(b => string.Create(CultureInfo.InvariantCulture, $"{b.Period:MMMM yyyy}, QAR {b.AmountQar:0.##}")));

    /// <summary>
    /// Business rules for a plan change. The AI agent calls this through a tool,
    /// so the rules are enforced in code, not left to the language model.
    /// </summary>
    public void ChangePlan(Plan newPlan)
    {
        EnsurePlanChangeAllowed(newPlan);
        PlanId = newPlan.Id;
        Plan = newPlan;
    }

    /// <summary>Checks the rules without changing anything (used before asking the customer to confirm).</summary>
    public void EnsurePlanChangeAllowed(Plan newPlan)
    {
        ArgumentNullException.ThrowIfNull(newPlan);

        if (!newPlan.IsActive)
            throw new DomainException($"The plan '{newPlan.NameEn}' is no longer available.");

        if (newPlan.Id == PlanId)
            throw new DomainException($"The customer is already on the '{newPlan.NameEn}' plan.");

        if (HasOverdueBills)
            throw new DomainException(
                $"Plan changes are not allowed while the account has an overdue bill ({DescribeOverdueBills()}). " +
                "The overdue amount must be paid first.");
    }

    public void SetRoaming(bool enabled)
    {
        EnsureRoamingChangeAllowed(enabled);
        IsRoamingEnabled = enabled;
    }

    public void EnsureRoamingChangeAllowed(bool enabled)
    {
        if (enabled == IsRoamingEnabled)
            throw new DomainException($"Roaming is already {(enabled ? "on" : "off")}.");

        if (enabled && HasOverdueBills)
            throw new DomainException($"Roaming cannot be activated while the account has an overdue bill ({DescribeOverdueBills()}).");
    }
}
