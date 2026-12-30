using System.ClientModel.Primitives;
using System.Diagnostics;
using Microsoft.Extensions.Logging;

namespace SmartSupport.Infrastructure.Ai;

/// <summary>
/// Logs every HTTP attempt to the AI provider: status code and time until the answer starts.
/// The SDK retries busy (503) and rate-limited (429) calls silently, which looks like a slow AI. This makes it visible.
/// Logs no prompts, answers or keys.
/// </summary>
public sealed class ModelCallLoggingPolicy(ILogger logger) : PipelinePolicy
{
    public override void Process(PipelineMessage message, IReadOnlyList<PipelinePolicy> pipeline, int currentIndex)
    {
        var stopwatch = Stopwatch.StartNew();
        try
        {
            ProcessNext(message, pipeline, currentIndex);
        }
        finally
        {
            Log(message, stopwatch);
        }
    }

    public override async ValueTask ProcessAsync(PipelineMessage message, IReadOnlyList<PipelinePolicy> pipeline, int currentIndex)
    {
        var stopwatch = Stopwatch.StartNew();
        try
        {
            await ProcessNextAsync(message, pipeline, currentIndex);
        }
        finally
        {
            Log(message, stopwatch);
        }
    }

    private void Log(PipelineMessage message, Stopwatch stopwatch)
    {
        var status = message.Response?.Status ?? 0; // 0 = no answer (timeout or network error)
        logger.Log(status == 200 ? LogLevel.Information : LogLevel.Warning,
            "AI provider call: status {Status} after {DurationMs} ms", status, stopwatch.ElapsedMilliseconds);
    }
}
