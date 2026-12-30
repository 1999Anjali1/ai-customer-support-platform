using Microsoft.Extensions.AI;
using SmartSupport.Application.Chat;
using SmartSupport.Domain.Common;
using SmartSupport.Domain.Entities;
using SmartSupport.Domain.Enums;

namespace SmartSupport.UnitTests;

public class RefundRequestTests
{
    private static (CustomerAccount Account, Bill Bill) NewAccount(decimal amount = 100, BillStatus status = BillStatus.Paid)
    {
        var plan = new Plan { Code = "SMART-50", NameEn = "Smart 50", NameAr = "سمارت 50", MonthlyPriceQar = 50 };
        var account = new CustomerAccount
        {
            AccountNumber = "SA-1", MobileNumber = "+974 5000 0000", FullName = "Test Customer", PlanId = plan.Id, Plan = plan
        };
        var bill = new Bill { CustomerAccountId = account.Id, AmountQar = amount, Status = status, Period = new DateOnly(2026, 11, 1) };
        account.Bills.Add(bill);
        return (account, bill);
    }

    [Fact]
    public void Submit_creates_a_request_that_waits_for_a_human()
    {
        var (account, bill) = NewAccount();

        var refund = RefundRequest.Submit(account, bill, 35, " Roaming was off ");

        Assert.StartsWith("RFD-", refund.Number);
        Assert.Equal(RefundStatus.PendingReview, refund.Status);
        Assert.Equal("Roaming was off", refund.Reason);
        Assert.Equal(35m, bill.DisputedAmountQar);
        Assert.Equal(0m, bill.CreditedAmountQar);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-5)]
    [InlineData(100.01)]
    [InlineData(10.005)]
    public void Invalid_amounts_are_rejected(double amount)
    {
        var (account, bill) = NewAccount();

        Assert.Throws<DomainException>(() => RefundRequest.Submit(account, bill, (decimal)amount, "wrong charge"));
        Assert.Equal(0m, bill.DisputedAmountQar);
    }

    [Fact]
    public void Another_customers_bill_is_rejected()
    {
        var (account, _) = NewAccount();
        var (_, someoneElsesBill) = NewAccount();

        Assert.Throws<DomainException>(() => RefundRequest.Submit(account, someoneElsesBill, 10, "wrong charge"));
    }

    [Fact]
    public void Only_one_open_request_per_bill()
    {
        var (account, bill) = NewAccount();
        RefundRequest.Submit(account, bill, 10, "first");

        Assert.Throws<DomainException>(() => RefundRequest.Submit(account, bill, 10, "second"));
    }

    [Fact]
    public void Approved_refunds_can_never_add_up_to_more_than_the_bill()
    {
        var (account, bill) = NewAccount(amount: 100);
        RefundRequest.Submit(account, bill, 70, "first").Approve(Guid.NewGuid());

        Assert.Equal(30m, bill.RefundableAmountQar);
        Assert.Throws<DomainException>(() => RefundRequest.Submit(account, bill, 31, "second"));
        RefundRequest.Submit(account, bill, 30, "second");
    }

    [Fact]
    public void Rejecting_needs_a_reason_and_frees_the_bill()
    {
        var (account, bill) = NewAccount();
        var refund = RefundRequest.Submit(account, bill, 40, "wrong charge");

        Assert.Throws<DomainException>(() => refund.Reject(Guid.NewGuid(), " "));
        refund.Reject(Guid.NewGuid(), "The roaming usage is correct.");

        Assert.Equal(RefundStatus.Rejected, refund.Status);
        Assert.Equal(0m, bill.DisputedAmountQar);
        Assert.Equal(100m, bill.RefundableAmountQar);
    }

    [Fact]
    public void A_request_can_only_be_reviewed_once()
    {
        var (account, bill) = NewAccount();
        var refund = RefundRequest.Submit(account, bill, 40, "wrong charge");
        refund.Approve(Guid.NewGuid());

        Assert.Throws<DomainException>(() => refund.Reject(Guid.NewGuid(), "changed my mind"));
        Assert.Equal(40m, bill.CreditedAmountQar);
    }

    [Fact]
    public void Disputed_amount_does_not_count_as_overdue_until_it_is_rejected()
    {
        var (account, bill) = NewAccount(amount: 50, status: BillStatus.Overdue);
        Assert.True(account.HasOverdueBills);

        var refund = RefundRequest.Submit(account, bill, 50, "wrong charge");
        Assert.False(account.HasOverdueBills);

        refund.Reject(Guid.NewGuid(), "The charge is correct.");
        Assert.True(account.HasOverdueBills);
    }

    [Fact]
    public void The_overdue_message_names_the_right_month()
    {
        var (account, _) = NewAccount(amount: 50, status: BillStatus.Overdue); // November
        account.Bills.Add(new Bill { CustomerAccountId = account.Id, AmountQar = 50, Status = BillStatus.Unpaid, Period = new DateOnly(2026, 12, 1) });

        var ex = Assert.Throws<DomainException>(() => account.SetRoaming(true));

        Assert.Contains("November 2026, QAR 50", ex.Message);
        Assert.DoesNotContain("December", ex.Message);
    }

    [Fact]
    public void Disputing_part_of_an_overdue_bill_does_not_unlock_the_account()
    {
        var (account, bill) = NewAccount(amount: 50, status: BillStatus.Overdue);

        RefundRequest.Submit(account, bill, 1, "small dispute");

        Assert.True(account.HasOverdueBills);
    }
}

public class PendingActionTests
{
    private static readonly DateTime Now = new(2026, 12, 30, 10, 0, 0, DateTimeKind.Utc);

    private static PendingAction NewAction() => PendingAction.Propose(
        Conversation.Start(Guid.NewGuid(), "en"), PendingActionType.SetRoaming, "{}", "Turn roaming ON.", "تفعيل التجوال.", Now);

    [Fact]
    public void Can_be_confirmed_only_once()
    {
        var action = NewAction();
        action.Confirm(Now.AddMinutes(1));

        Assert.Equal(PendingActionStatus.Confirmed, action.Status);
        Assert.Throws<DomainException>(() => action.Confirm(Now.AddMinutes(1)));
        Assert.Throws<DomainException>(() => action.Cancel(Now.AddMinutes(1)));
    }

    [Fact]
    public void Expires_after_ten_minutes()
    {
        var action = NewAction();

        Assert.True(action.IsOpen(Now.AddMinutes(9)));
        Assert.Throws<DomainException>(() => action.Confirm(Now.AddMinutes(10)));
    }

    [Fact]
    public void A_replaced_proposal_cannot_be_confirmed()
    {
        var action = NewAction();
        action.Supersede(Now);

        Assert.Throws<DomainException>(() => action.Confirm(Now));
    }
}

public class ReplyTrackerTests
{
    [Fact]
    public void Only_one_reply_at_a_time_per_conversation()
    {
        var tracker = new ReplyTracker();
        Guid a = Guid.NewGuid(), b = Guid.NewGuid();

        using (tracker.TryStart(a))
        {
            Assert.True(tracker.IsReplying(a));
            Assert.Null(tracker.TryStart(a));
            Assert.NotNull(tracker.TryStart(b)); // other chats are not blocked
        }

        Assert.False(tracker.IsReplying(a));
        Assert.NotNull(tracker.TryStart(a));
    }
}

public class TokenCounterTests
{
    private static ChatResponseUpdate Usage(string responseId, long input, long output) => new()
    {
        ResponseId = responseId,
        Contents = [new UsageContent(new UsageDetails { InputTokenCount = input, OutputTokenCount = output })]
    };

    [Fact]
    public void Running_totals_are_counted_once_per_model_call()
    {
        var counter = new TokenCounter();
        counter.Add(Usage("call-1", 2000, 10));
        counter.Add(Usage("call-1", 2000, 25)); // same call, later chunk
        counter.Add(Usage("call-2", 2300, 40));

        Assert.Equal(4300, counter.Input);
        Assert.Equal(65, counter.Output);
    }

    [Fact]
    public void Stays_empty_when_the_provider_reports_nothing()
    {
        Assert.Null(new TokenCounter().Input);
    }
}

/// <summary>Guards the most important security rule: the model can propose changes but never confirm them.</summary>
public class AiCannotConfirmTests
{
    private static List<AIFunction> Tools() =>
        new SupportTools(null!, null!, null!, Conversation.Start(Guid.NewGuid(), "en"), Guid.NewGuid())
            .AsAITools().Cast<AIFunction>().ToList();

    [Fact]
    public void No_tool_can_confirm_approve_or_review()
    {
        Assert.All(Tools(), tool =>
        {
            foreach (var word in new[] { "confirm", "approve", "review" })
            {
                Assert.DoesNotContain(word, tool.Name, StringComparison.OrdinalIgnoreCase);
                // property names only: descriptions are allowed to mention the Confirm button
                foreach (var parameter in tool.JsonSchema.GetProperty("properties").EnumerateObject())
                    Assert.DoesNotContain(word, parameter.Name, StringComparison.OrdinalIgnoreCase);
            }
        });
    }

    [Fact]
    public void The_prompt_tells_the_model_what_the_customer_really_confirmed()
    {
        var customer = new User { Email = "c@demo.qa", FullName = "Test Customer", Role = UserRole.Customer };
        var conversation = Conversation.Start(customer.Id, "en");
        var now = DateTime.UtcNow;
        var done = PendingAction.Propose(conversation, PendingActionType.SetRoaming, "{}", "Turn roaming ON.", "-", now);
        done.Confirm(now);
        var waiting = PendingAction.Propose(conversation, PendingActionType.ChangePlan, "{}", "Change to Smart 150.", "-", now);

        var prompt = SupportAgent.BuildPrompt(conversation, customer, account: null, [done, waiting])[0].Text;

        Assert.Contains("[CONFIRMED] Turn roaming ON.", prompt);
        Assert.Contains("[WAITING FOR CUSTOMER] Change to Smart 150.", prompt);
    }
}
