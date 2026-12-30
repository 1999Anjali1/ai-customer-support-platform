using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using SmartSupport.Application.Abstractions;
using SmartSupport.Application.Dtos;
using SmartSupport.Domain.Common;
using SmartSupport.Domain.Entities;
using SmartSupport.Domain.Enums;

namespace SmartSupport.Application.Actions;

// What each action needs in order to run. Saved as JSON in PendingAction.Payload.
public record ChangePlanPayload(Guid PlanId, decimal MonthlyPriceQar);
public record SetRoamingPayload(bool Enabled);
public record RequestRefundPayload(Guid BillId, decimal AmountQar, string Reason);

/// <summary>
/// Runs or cancels a change the AI proposed. Only reachable through the authenticated REST API
/// (the Confirm and Cancel buttons), never through an AI tool.
/// </summary>
public sealed class PendingActionService(IAppDbContext db, ISupportNotifier notifier)
{
    /// <summary>The open proposal in a chat, so the card is still there after a page refresh.</summary>
    public async Task<PendingActionDto?> GetOpenAsync(Guid conversationId, Guid customerUserId, CancellationToken ct = default)
    {
        var now = DateTime.UtcNow;
        var action = await db.PendingActions.AsNoTracking()
            .Where(a => a.ConversationId == conversationId && a.CustomerUserId == customerUserId
                        && a.Status == PendingActionStatus.Pending && a.ExpiresAt > now)
            .OrderByDescending(a => a.CreatedAt)
            .FirstOrDefaultAsync(ct);
        return action?.ToDto();
    }

    public async Task<PendingActionDto> ConfirmAsync(Guid actionId, Guid customerUserId, CancellationToken ct = default)
    {
        var (action, conversation) = await LoadAsync(actionId, customerUserId, ct);
        var now = DateTime.UtcNow;
        if (!action.IsOpen(now)) action.Confirm(now); // throws the right "expired" / "already handled" error

        (string En, string Ar) note;
        try
        {
            // The rules are checked again here: things may have changed since the AI proposed this.
            note = await ApplyAsync(action, ct);
            action.Confirm(now);
        }
        catch (DomainException ex)
        {
            action.Fail(now);
            note = ($"⚠️ This could not be done: {ex.Message}", $"⚠️ تعذّر تنفيذ الطلب: {ex.Message}");
        }

        await FinishAsync(conversation, note, ct);
        return action.ToDto();
    }

    public async Task<PendingActionDto> CancelAsync(Guid actionId, Guid customerUserId, CancellationToken ct = default)
    {
        var (action, conversation) = await LoadAsync(actionId, customerUserId, ct);
        action.Cancel(DateTime.UtcNow);
        await FinishAsync(conversation, ("Cancelled. Nothing was changed.", "تم الإلغاء. لم يتغير أي شيء."), ct);
        return action.ToDto();
    }

    private async Task<(string En, string Ar)> ApplyAsync(PendingAction action, CancellationToken ct)
    {
        var accountId = await db.Users.Where(u => u.Id == action.CustomerUserId).Select(u => u.CustomerAccountId).FirstOrDefaultAsync(ct);
        var account = await db.CustomerAccounts
                          .Include(a => a.Plan)
                          .Include(a => a.Bills)
                          .FirstOrDefaultAsync(a => a.Id == accountId, ct)
                      ?? throw new DomainException("No telecom account is linked to this customer.");

        switch (action.Type)
        {
            case PendingActionType.ChangePlan:
            {
                var payload = Read<ChangePlanPayload>(action);
                var plan = await db.Plans.FirstOrDefaultAsync(p => p.Id == payload.PlanId, ct)
                           ?? throw new DomainException("This plan is no longer available.");
                if (plan.MonthlyPriceQar != payload.MonthlyPriceQar)
                    throw new DomainException("The price of this plan has changed. Please ask again to see the new price.");
                account.ChangePlan(plan);
                return ($"✅ Your plan is now {plan.NameEn} (QAR {plan.MonthlyPriceQar:0.##}/month).",
                        $"✅ باقتك الآن {plan.NameAr} ({plan.MonthlyPriceQar:0.##} ر.ق شهرياً).");
            }
            case PendingActionType.SetRoaming:
            {
                var payload = Read<SetRoamingPayload>(action);
                account.SetRoaming(payload.Enabled);
                return payload.Enabled
                    ? ("✅ Roaming is now on.", "✅ تم تفعيل التجوال.")
                    : ("✅ Roaming is now off.", "✅ تم إيقاف التجوال.");
            }
            case PendingActionType.RequestRefund:
            {
                var payload = Read<RequestRefundPayload>(action);
                var bill = account.Bills.FirstOrDefault(b => b.Id == payload.BillId)
                           ?? throw new DomainException("This bill does not belong to the customer.");
                var refund = RefundRequest.Submit(account, bill, payload.AmountQar, payload.Reason, action.ConversationId);
                db.RefundRequests.Add(refund);
                return ($"✅ Refund request {refund.Number} for QAR {refund.AmountQar:0.##} was sent to the billing team. They reply within 3 working days.",
                        $"✅ تم إرسال طلب الاسترداد {refund.Number} بمبلغ {refund.AmountQar:0.##} ر.ق إلى فريق الفواتير. الرد خلال 3 أيام عمل.");
            }
            default:
                throw new InvalidOperationException($"Unknown action type {action.Type}.");
        }
    }

    /// <summary>Saves the change, the action's new status and the chat note in ONE transaction, then updates the browser.</summary>
    private async Task FinishAsync(Conversation conversation, (string En, string Ar) note, CancellationToken ct)
    {
        var message = conversation.AddMessage(MessageSender.System, conversation.Language == "ar" ? note.Ar : note.En);
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            // Double click or two tabs: Status is a concurrency token, so only the first request is saved.
            throw new DomainException("This request has already been handled.");
        }
        await notifier.MessageAddedAsync(message.ToDto());
    }

    private async Task<(PendingAction, Conversation)> LoadAsync(Guid actionId, Guid customerUserId, CancellationToken ct)
    {
        var action = await db.PendingActions.FirstOrDefaultAsync(a => a.Id == actionId, ct)
                     ?? throw new NotFoundException("Request not found.");
        if (action.CustomerUserId != customerUserId)
            throw new ForbiddenException("This is not your request.");

        var conversation = await db.Conversations.FirstOrDefaultAsync(c => c.Id == action.ConversationId, ct)
                           ?? throw new NotFoundException("Conversation not found.");
        if (conversation.Status == ConversationStatus.Resolved)
            throw new DomainException("This conversation is closed. Please start a new chat.");
        return (action, conversation);
    }

    private static T Read<T>(PendingAction action) =>
        JsonSerializer.Deserialize<T>(action.Payload) ?? throw new InvalidOperationException("Empty action payload.");
}
