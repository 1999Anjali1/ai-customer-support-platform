using System.ClientModel;
using System.ClientModel.Primitives;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace SmartSupport.Infrastructure.Ai;

/// <summary>
/// Sends every retry to a second model. When a model is overloaded, asking the same one again often fails too;
/// another model usually has free capacity. Runs once per try, inside the SDK's own retry loop, so streaming and
/// tool calling work as before.
/// </summary>
public sealed class FallbackModelPolicy(string fallbackModel) : PipelinePolicy
{
    // Set when the provider says the second model can't be used (for example a wrong name), so we stop asking for it.
    private volatile bool _unavailable;

    public override void Process(PipelineMessage message, IReadOnlyList<PipelinePolicy> pipeline, int currentIndex)
    {
        var original = UseFallbackOnRetry(message);
        ProcessNext(message, pipeline, currentIndex);
        if (original is not null && IsRejected(message))
        {
            GoBackTo(original, message);
            ProcessNext(message, pipeline, currentIndex);
        }
    }

    public override async ValueTask ProcessAsync(PipelineMessage message, IReadOnlyList<PipelinePolicy> pipeline, int currentIndex)
    {
        var original = UseFallbackOnRetry(message);
        await ProcessNextAsync(message, pipeline, currentIndex).ConfigureAwait(false);
        if (original is not null && IsRejected(message))
        {
            GoBackTo(original, message);
            await ProcessNextAsync(message, pipeline, currentIndex).ConfigureAwait(false);
        }
    }

    /// <summary>Returns the original request body when this try was switched to the second model, otherwise null.</summary>
    private BinaryContent? UseFallbackOnRetry(PipelineMessage message)
    {
        var isRetry = message.TryGetProperty(typeof(FallbackModelPolicy), out _);
        message.SetProperty(typeof(FallbackModelPolicy), true);

        var original = message.Request.Content;
        if (!isRetry || _unavailable || original is null) return null;

        using var buffer = new MemoryStream();
        original.WriteTo(buffer);
        var changed = WithModel(buffer.ToArray(), fallbackModel);
        if (changed is null) return null;

        message.Request.Content = BinaryContent.Create(BinaryData.FromBytes(changed));
        return original;
    }

    private static bool IsRejected(PipelineMessage message) => message.Response?.Status is 400 or 403 or 404;

    private void GoBackTo(BinaryContent original, PipelineMessage message)
    {
        _unavailable = true;
        message.Response?.Dispose();
        message.Request.Content = original;
    }

    /// <summary>The same JSON body with another model name, or null when there is nothing to change.</summary>
    public static byte[]? WithModel(byte[] requestBody, string model)
    {
        try
        {
            if (JsonNode.Parse(requestBody) is not JsonObject root) return null;
            if (root["model"] is not JsonValue current || !current.TryGetValue<string>(out var name) || name == model) return null;
            root["model"] = model;
            return Encoding.UTF8.GetBytes(root.ToJsonString());
        }
        catch (JsonException)
        {
            return null;
        }
    }
}
