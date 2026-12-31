namespace SmartSupport.Infrastructure.Demo;

/// <summary>
/// Settings for a public demo on the internet, where strangers share the same demo accounts.
/// Off by default: a normal installation keeps its data and has no limits.
/// </summary>
public sealed class DemoOptions
{
    public const string Section = "Demo";

    /// <summary>Resets customer data, protects the help articles and limits AI calls.</summary>
    public bool Public { get; set; }

    /// <summary>All AI calls per day together, so visitors can't use up the whole free quota.</summary>
    public int MaxAiCallsPerDay { get; set; } = 400;
}
