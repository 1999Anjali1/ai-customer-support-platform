using System.Linq.Expressions;
using Microsoft.EntityFrameworkCore;
using SmartSupport.Application.Abstractions;
using SmartSupport.Application.Dtos;
using SmartSupport.Domain.Common;
using SmartSupport.Domain.Entities;
using SmartSupport.Domain.Enums;

namespace SmartSupport.Application.Refunds;

/// <summary>Lists refund requests and records the human decision.</summary>
public sealed class RefundService(IAppDbContext db)
{
    public async Task<IReadOnlyList<RefundDto>> ListForCustomerAsync(Guid customerUserId, CancellationToken ct = default)
    {
        var accountId = await db.Users.Where(u => u.Id == customerUserId).Select(u => u.CustomerAccountId).FirstOrDefaultAsync(ct);
        if (accountId is null) return [];

        return await db.RefundRequests.AsNoTracking()
            .Where(r => r.CustomerAccountId == accountId)
            .OrderByDescending(r => r.CreatedAt)
            .Select(Projection)
            .ToListAsync(ct);
    }

    public async Task<IReadOnlyList<RefundDto>> ListAllAsync(RefundStatus? status, CancellationToken ct = default)
    {
        var query = db.RefundRequests.AsNoTracking();
        if (status is not null) query = query.Where(r => r.Status == status);

        return await query.OrderByDescending(r => r.CreatedAt).Take(200).Select(Projection).ToListAsync(ct);
    }

    public Task ApproveAsync(Guid id, Guid reviewerId, string? note, CancellationToken ct = default) =>
        ReviewAsync(id, r => r.Approve(reviewerId, note), ct);

    public Task RejectAsync(Guid id, Guid reviewerId, string? note, CancellationToken ct = default) =>
        ReviewAsync(id, r => r.Reject(reviewerId, note), ct);

    private async Task ReviewAsync(Guid id, Action<RefundRequest> decide, CancellationToken ct)
    {
        var request = await db.RefundRequests.Include(r => r.Bill).FirstOrDefaultAsync(r => r.Id == id, ct)
                      ?? throw new NotFoundException("Refund request not found.");
        decide(request);

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            // Two agents clicked at the same time: the first decision stands.
            throw new DomainException("This refund request has already been reviewed.");
        }
    }

    private static readonly Expression<Func<RefundRequest, RefundDto>> Projection = r =>
        new RefundDto(
            r.Id, r.Number, r.CustomerAccount!.FullName, r.Bill!.Period, r.Bill.AmountQar, r.AmountQar, r.Reason, r.Status,
            r.ReviewedBy != null ? r.ReviewedBy.FullName : null, r.ReviewNote, r.ConversationId, r.CreatedAt, r.ReviewedAt);
}
