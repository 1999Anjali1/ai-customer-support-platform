using System.ComponentModel;
using ModelContextProtocol;
using ModelContextProtocol.Server;
using SmartSupport.Api.Auth;
using SmartSupport.Application.Accounts;
using SmartSupport.Application.Knowledge;
using SmartSupport.Application.Refunds;
using SmartSupport.Application.Tickets;

namespace SmartSupport.Api.Mcp;

/// <summary>
/// The MCP tools. All of them only read. The customer always comes from the key, never from a parameter,
/// so an AI app can't ask for someone else's data. The data leaves our system, so it is kept to what is needed:
/// no account number, and only the last digits of the phone number.
/// </summary>
[McpServerToolType]
public sealed class CustomerTools(
    AccountService accounts,
    TicketService tickets,
    RefundService refunds,
    KnowledgeService knowledge,
    IHttpContextAccessor http)
{
    private Guid CustomerId => http.HttpContext?.User.GetUserId() ?? throw new McpException("Not signed in.");

    [McpServerTool(Name = "get_account_summary", Title = "Account summary", ReadOnly = true, OpenWorld = false)]
    [Description("The customer's plan, data usage, roaming status and outstanding balance.")]
    public async Task<AccountSummary> GetAccountSummary(CancellationToken ct)
    {
        var a = await accounts.GetForUserAsync(CustomerId, ct) ?? throw new McpException("No telecom account is linked to this customer.");
        return new AccountSummary(
            a.FullName, MaskPhone(a.MobileNumber), a.Plan.NameEn, a.Plan.MonthlyPriceQar, a.Plan.DataGb, a.DataUsedGb,
            a.IsRoamingEnabled, a.OutstandingQar);
    }

    [McpServerTool(Name = "get_recent_bills", Title = "Recent bills", ReadOnly = true, OpenWorld = false)]
    [Description("The customer's last 6 monthly bills, newest first. A bill is overdue only when isOverdue is true; don't work it out from the due date.")]
    public async Task<IReadOnlyList<BillItem>> GetRecentBills(CancellationToken ct)
    {
        var a = await accounts.GetForUserAsync(CustomerId, ct) ?? throw new McpException("No telecom account is linked to this customer.");
        return a.Bills
            .Select(b => new BillItem(b.Period.ToString("yyyy-MM"), b.AmountQar, b.DueDate.ToString("yyyy-MM-dd"), b.Status.ToString(), b.IsOverdue))
            .ToList();
    }

    [McpServerTool(Name = "list_available_plans", Title = "Available plans", ReadOnly = true, OpenWorld = false)]
    [Description("All mobile plans that can be bought now, with prices in QAR per month. A missing dataGb or localMinutes means unlimited.")]
    public async Task<IReadOnlyList<PlanItem>> ListAvailablePlans(CancellationToken ct) =>
        (await accounts.ListPlansAsync(ct))
            .Select(p => new PlanItem(p.Code, p.NameEn, p.MonthlyPriceQar, p.DataGb, p.LocalMinutes, p.Is5G))
            .ToList();

    [McpServerTool(Name = "get_my_tickets", Title = "Support tickets", ReadOnly = true, OpenWorld = false)]
    [Description("The customer's support tickets and their status.")]
    public async Task<IReadOnlyList<TicketItem>> GetMyTickets(CancellationToken ct) =>
        (await tickets.ListForCustomerAsync(CustomerId, ct))
            .Select(t => new TicketItem(t.Number, t.Category.ToString(), t.Status.ToString(), t.Subject, t.CreatedAt.ToString("yyyy-MM-dd")))
            .ToList();

    [McpServerTool(Name = "get_my_refunds", Title = "Refund requests", ReadOnly = true, OpenWorld = false)]
    [Description("The customer's refund requests and the billing team's decisions.")]
    public async Task<IReadOnlyList<RefundItem>> GetMyRefunds(CancellationToken ct) =>
        (await refunds.ListForCustomerAsync(CustomerId, ct))
            .Select(r => new RefundItem(r.Number, r.BillPeriod.ToString("yyyy-MM"), r.AmountQar, r.Status.ToString(), r.ReviewNote))
            .ToList();

    [McpServerTool(Name = "search_help_centre", Title = "Search help centre", ReadOnly = true, OpenWorld = false)]
    [Description("Search the company's help articles (roaming, billing, plans, eSIM, network, payments).")]
    public async Task<IReadOnlyList<HelpItem>> SearchHelpCentre(
        [Description("What to look for, e.g. 'roaming pack for Saudi Arabia'.")] string query, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(query) || query.Length > 300)
            throw new McpException("The query must have 1 to 300 characters.");
        return (await knowledge.SearchAsync(query, ct)).Select(h => new HelpItem(h.ArticleTitle, h.Content)).ToList();
    }

    internal static string MaskPhone(string number)
    {
        var digits = new string(number.Where(char.IsDigit).ToArray());
        return digits.Length < 4 ? "hidden" : $"•••• {digits[^4..]}";
    }
}

public record AccountSummary(
    string CustomerName, string MobileNumber, string Plan, decimal MonthlyPriceQar, int? DataGb, decimal DataUsedGb,
    bool RoamingOn, decimal OutstandingQar);
public record BillItem(string Month, decimal AmountQar, string DueDate, string Status, bool IsOverdue);
public record PlanItem(string Code, string Name, decimal MonthlyPriceQar, int? DataGb, int? LocalMinutes, bool Is5G);
public record TicketItem(string Number, string Category, string Status, string Subject, string Created);
public record RefundItem(string Number, string BillMonth, decimal AmountQar, string Status, string? ReviewNote);
public record HelpItem(string Article, string Text);
