using SmartSupport.Infrastructure.Demo;
using SmartSupport.Infrastructure.Persistence;

namespace SmartSupport.UnitTests;

public class PublicDemoTests
{
    [Fact]
    public void A_hosting_url_becomes_an_npgsql_connection_string()
    {
        var result = ConnectionStrings.Normalize("postgresql://ana:p%40ss%3Bword@ep-cool.eu.neon.tech/shop?sslmode=require&channel_binding=require");

        Assert.Contains("ep-cool.eu.neon.tech", result);
        Assert.Contains("5432", result);
        Assert.Contains("shop", result);
        Assert.Contains("p@ss;word", result); // quoted by the builder, so the ; doesn't end the value
        Assert.Contains("Require", result);
    }

    [Fact]
    public void A_normal_connection_string_is_not_changed()
    {
        const string normal = "Host=db;Port=5432;Database=smartsupport;Username=u;Password=p";

        Assert.Equal(normal, ConnectionStrings.Normalize(normal));
    }

    [Fact]
    public void The_daily_limit_stops_and_starts_again_the_next_day()
    {
        var counter = new DailyCounter(maximum: 2);
        var today = new DateTime(2026, 12, 30, 12, 0, 0, DateTimeKind.Utc);

        Assert.True(counter.TryUse(today));
        Assert.True(counter.TryUse(today));
        Assert.False(counter.TryUse(today));
        Assert.True(counter.TryUse(today.AddDays(1)));
    }
}
