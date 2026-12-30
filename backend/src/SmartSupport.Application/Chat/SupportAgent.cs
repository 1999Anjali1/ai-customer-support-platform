using System.Diagnostics;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.AI;
using Microsoft.Extensions.Logging;
using SmartSupport.Application.Abstractions;
using SmartSupport.Application.Dtos;
using SmartSupport.Application.Memory;
using SmartSupport.Domain.Entities;
using SmartSupport.Domain.Enums;

namespace SmartSupport.Application.Chat;

/// <summary>
/// Produces one AI reply for a conversation.
///
/// Flow:
/// 1. Build the prompt: system instructions + the last N messages.
/// 2. Give the model the tools (SupportTools). The FunctionInvokingChatClient
///    registered in Infrastructure runs the tool-calling loop automatically:
///    model asks for a tool → C# method runs → result goes back to the model.
/// 3. Stream the final answer token-by-token to the browser via SignalR.
/// 4. Save the reply with the tools used and the knowledge base sources.
/// </summary>
public sealed class SupportAgent(
    IChatClient chatClient,
    IAppDbContext db,
    IKnowledgeSearch knowledge,
    ISupportNotifier notifier,
    MemoryService memory,
    ILogger<SupportAgent> logger)
{
    private const int HistoryLimit = 20;

    public async Task<Message> ReplyAsync(Conversation conversation, CancellationToken cancellationToken = default)
    {
        var customer = await db.Users.AsNoTracking()
            .FirstAsync(u => u.Id == conversation.CustomerUserId, cancellationToken);

        var account = customer.CustomerAccountId is null
            ? null
            : await db.CustomerAccounts.AsNoTracking()
                .Include(a => a.Plan)
                .FirstOrDefaultAsync(a => a.Id == customer.CustomerAccountId, cancellationToken);

        var recentActions = await db.PendingActions.AsNoTracking()
            .Where(a => a.ConversationId == conversation.Id)
            .OrderByDescending(a => a.CreatedAt)
            .Take(5)
            .ToListAsync(cancellationToken);
        recentActions.Reverse();

        var memories = await memory.RecallAsync(customer.Id, conversation.Id, cancellationToken);
        var prompt = BuildPrompt(conversation, customer, account, recentActions, memories);
        var tools = new SupportTools(db, knowledge, notifier, conversation, customer.CustomerAccountId);
        var options = new ChatOptions
        {
            Tools = tools.AsAITools(),
            // No temperature: newer models (e.g. Gemini 3.5+, OpenAI reasoning models) reject sampling parameters.
            ToolMode = ChatToolMode.Auto
        };

        var messageId = Guid.NewGuid();
        var reply = new StringBuilder();
        var usage = new TokenCounter();
        var stopwatch = Stopwatch.StartNew();

        try
        {
            await foreach (var update in chatClient.GetStreamingResponseAsync(prompt, options, cancellationToken))
            {
                usage.Add(update);
                var delta = update.Text;
                if (string.IsNullOrEmpty(delta)) continue;

                reply.Append(delta);
                await notifier.AssistantDeltaAsync(conversation.Id, messageId, delta);
            }
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            logger.LogError(ex, "AI reply failed for conversation {ConversationId}", conversation.Id);
            reply.Clear();
        }

        var text = reply.ToString().Trim();
        if (text.Length == 0) text = Prompts.Fallback(conversation.Language);

        var message = conversation.AddMessage(
            MessageSender.Assistant,
            text,
            toolsUsed: tools.UsedTools,
            sources: tools.Sources,
            messageId: messageId);
        message.InputTokens = usage.Input;
        message.OutputTokens = usage.Output;
        message.DurationMs = (int)stopwatch.ElapsedMilliseconds;
        logger.LogInformation(
            "AI reply {MessageId}: {DurationMs} ms, {InputTokens} input and {OutputTokens} output tokens, tools: {Tools}",
            messageId, message.DurationMs, usage.Input, usage.Output, string.Join(", ", tools.UsedTools));

        await db.SaveChangesAsync(cancellationToken);
        return message;
    }

    internal static List<ChatMessage> BuildPrompt(
        Conversation conversation, User customer, CustomerAccount? account,
        IReadOnlyList<PendingAction>? recentActions = null, IReadOnlyList<MemoryNoteDto>? memories = null)
    {
        var messages = new List<ChatMessage>
        {
            new(ChatRole.System, Prompts.SupportAgent(customer, account, DateTime.UtcNow, recentActions, memories, conversation.Language))
        };

        var history = conversation.Messages
            .OrderBy(m => m.CreatedAt)
            .TakeLast(HistoryLimit);

        foreach (var m in history)
        {
            switch (m.Sender)
            {
                case MessageSender.Customer:
                    messages.Add(new ChatMessage(ChatRole.User, m.Content));
                    break;
                case MessageSender.Assistant:
                    messages.Add(new ChatMessage(ChatRole.Assistant, m.Content));
                    break;
                case MessageSender.Agent:
                    messages.Add(new ChatMessage(ChatRole.Assistant, $"[Human agent] {m.Content}"));
                    break;
                // System notes ("transferred to an agent") are UI-only.
            }
        }

        return messages;
    }
}

/// <summary>
/// Adds up the tokens of one reply. A reply that uses tools makes several model calls, each with its own ResponseId.
/// Gemini repeats a running total on every streamed chunk, so only the highest value per call counts.
/// Stays null when the provider doesn't report usage, so the dashboard never shows a wrong zero.
/// </summary>
internal sealed class TokenCounter
{
    private readonly Dictionary<string, (long Input, long Output)> _calls = [];

    public int? Input => _calls.Count == 0 ? null : (int)_calls.Values.Sum(c => c.Input);
    public int? Output => _calls.Count == 0 ? null : (int)_calls.Values.Sum(c => c.Output);

    public void Add(ChatResponseUpdate update)
    {
        foreach (var usage in update.Contents.OfType<UsageContent>())
        {
            var key = update.ResponseId ?? string.Empty;
            var best = _calls.GetValueOrDefault(key);
            _calls[key] = (
                Math.Max(best.Input, usage.Details.InputTokenCount ?? 0),
                Math.Max(best.Output, usage.Details.OutputTokenCount ?? 0));
        }
    }
}
