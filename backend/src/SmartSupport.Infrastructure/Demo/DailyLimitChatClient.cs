using System.Runtime.CompilerServices;
using Microsoft.Extensions.AI;

namespace SmartSupport.Infrastructure.Demo;

/// <summary>
/// Stops calling the AI after a number of calls per day (UTC). One chat reply usually needs 2 calls.
/// The count is in memory, so it starts again when the server restarts.
/// </summary>
public sealed class DailyLimitChatClient(IChatClient inner, DailyCounter counter) : DelegatingChatClient(inner)
{
    private const string Text =
        "This public demo has reached its AI limit for today. Please try again tomorrow, or run the project yourself from GitHub.\n\n" +
        "وصل هذا العرض إلى حد استخدام الذكاء الاصطناعي لليوم. يرجى المحاولة غداً.";

    public override Task<ChatResponse> GetResponseAsync(
        IEnumerable<ChatMessage> messages, ChatOptions? options = null, CancellationToken cancellationToken = default) =>
        counter.TryUse(DateTime.UtcNow)
            ? base.GetResponseAsync(messages, options, cancellationToken)
            : Task.FromResult(new ChatResponse(new ChatMessage(ChatRole.Assistant, Text)));

    public override async IAsyncEnumerable<ChatResponseUpdate> GetStreamingResponseAsync(
        IEnumerable<ChatMessage> messages, ChatOptions? options = null,
        [EnumeratorCancellation] CancellationToken cancellationToken = default)
    {
        if (!counter.TryUse(DateTime.UtcNow))
        {
            yield return new ChatResponseUpdate(ChatRole.Assistant, Text);
            yield break;
        }

        await foreach (var update in base.GetStreamingResponseAsync(messages, options, cancellationToken))
            yield return update;
    }
}

/// <summary>Counts up to a maximum per UTC day.</summary>
public sealed class DailyCounter(int maximum)
{
    private readonly Lock _lock = new();
    private DateOnly _day;
    private int _used;

    public bool TryUse(DateTime nowUtc)
    {
        lock (_lock)
        {
            var today = DateOnly.FromDateTime(nowUtc);
            if (today != _day)
            {
                _day = today;
                _used = 0;
            }

            if (_used >= maximum) return false;
            _used++;
            return true;
        }
    }
}
