using Microsoft.EntityFrameworkCore;
using SmartSupport.Application.Abstractions;
using SmartSupport.Application.Dtos;
using SmartSupport.Domain.Enums;

namespace SmartSupport.Application.Memory;

/// <summary>
/// What the AI remembers about a customer from earlier chats.
/// Notes belong to the customer: only they can list them, and deleting is immediate and final.
/// </summary>
public sealed class MemoryService(IAppDbContext db)
{
    /// <summary>Few and recent: old notes are more likely to be wrong, and every note costs tokens.</summary>
    public const int MaxNotes = 3;
    public static readonly TimeSpan MaxAge = TimeSpan.FromDays(90);

    /// <summary>The notes the AI gets in its next reply. This is also exactly what the customer sees.</summary>
    public async Task<IReadOnlyList<MemoryNoteDto>> RecallAsync(
        Guid customerUserId, Guid? exceptConversationId = null, CancellationToken ct = default)
    {
        var cutoff = DateTime.UtcNow - MaxAge;
        return await db.Conversations.AsNoTracking()
            .Where(c => c.CustomerUserId == customerUserId && c.Id != exceptConversationId
                        && c.MemoryNote != null && c.MemoryNote != "" && c.LastMessageAt > cutoff)
            .OrderByDescending(c => c.LastMessageAt)
            .Take(MaxNotes)
            .Select(c => new MemoryNoteDto(c.Id, c.MemoryNote!, c.LastMessageAt))
            .ToListAsync(ct);
    }

    public async Task ForgetAsync(Guid customerUserId, Guid conversationId, CancellationToken ct = default)
    {
        // Filtering on the owner means someone else's note looks the same as one that doesn't exist.
        var conversation = await db.Conversations
                               .FirstOrDefaultAsync(c => c.Id == conversationId && c.CustomerUserId == customerUserId, ct)
                           ?? throw new NotFoundException("Note not found.");
        conversation.Forget();
        await db.SaveChangesAsync(ct);
    }

    /// <summary>
    /// Deletes every note, also older ones the AI no longer uses, and stops notes that are still being prepared
    /// for finished chats. Otherwise a note could appear a minute after the customer pressed "Forget everything".
    /// </summary>
    public async Task ForgetAllAsync(Guid customerUserId, CancellationToken ct = default)
    {
        var conversations = await db.Conversations
            .Where(c => c.CustomerUserId == customerUserId && c.MemoryNote != ""
                        && (c.MemoryNote != null || c.Status == ConversationStatus.Resolved))
            .ToListAsync(ct);
        foreach (var conversation in conversations) conversation.Forget();
        await db.SaveChangesAsync(ct);
    }
}
