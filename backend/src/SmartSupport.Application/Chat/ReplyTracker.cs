using System.Collections.Concurrent;

namespace SmartSupport.Application.Chat;

/// <summary>
/// Remembers which conversations have an AI reply in progress, so one chat never gets two replies at once
/// (for example when the customer refreshes the page and sends the question again).
/// In memory, per server instance: with several servers this would move to Redis or a database lock.
/// </summary>
public sealed class ReplyTracker
{
    private readonly ConcurrentDictionary<Guid, byte> _active = new();

    public bool IsReplying(Guid conversationId) => _active.ContainsKey(conversationId);

    /// <summary>Returns null when a reply is already in progress. Dispose the result when the reply is finished.</summary>
    public IDisposable? TryStart(Guid conversationId) =>
        _active.TryAdd(conversationId, 0) ? new Lease(this, conversationId) : null;

    private sealed class Lease(ReplyTracker tracker, Guid conversationId) : IDisposable
    {
        public void Dispose() => tracker._active.TryRemove(conversationId, out _);
    }
}
