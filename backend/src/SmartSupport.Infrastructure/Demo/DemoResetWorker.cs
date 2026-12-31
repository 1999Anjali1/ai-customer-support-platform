using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using SmartSupport.Domain.Enums;
using SmartSupport.Infrastructure.Persistence;

namespace SmartSupport.Infrastructure.Demo;

/// <summary>
/// Public demo only. The demo data is reset at every start (see Program.cs), and here every few hours when nobody
/// is chatting, in case the server stays awake for a long time.
/// </summary>
public sealed class DemoResetWorker(
    IServiceScopeFactory scopeFactory, IOptions<DemoOptions> options, ILogger<DemoResetWorker> logger) : BackgroundService
{
    private static readonly TimeSpan ResetEvery = TimeSpan.FromHours(6);
    private static readonly TimeSpan Quiet = TimeSpan.FromMinutes(30);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (!options.Value.Public) return;

        var lastReset = DateTime.UtcNow;
        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(15));
        while (await timer.WaitForNextTickAsync(stoppingToken))
        {
            if (DateTime.UtcNow - lastReset < ResetEvery) continue;
            try
            {
                using var scope = scopeFactory.CreateScope();
                var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
                var quietSince = DateTime.UtcNow - Quiet;
                if (await db.Messages.AnyAsync(m => m.Sender == MessageSender.Customer && m.CreatedAt > quietSince, stoppingToken))
                    continue; // someone is trying the demo right now

                await scope.ServiceProvider.GetRequiredService<DbInitializer>().ResetDemoAsync(stoppingToken);
                lastReset = DateTime.UtcNow;
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                logger.LogError(ex, "Demo reset failed");
            }
        }
    }
}
