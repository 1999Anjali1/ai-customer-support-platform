using System.Text;
using SmartSupport.Infrastructure.Ai;

namespace SmartSupport.UnitTests;

public class FallbackModelTests
{
    private static string? Change(string body, string model = "backup")
    {
        var result = FallbackModelPolicy.WithModel(Encoding.UTF8.GetBytes(body), model);
        return result is null ? null : Encoding.UTF8.GetString(result);
    }

    [Fact]
    public void Only_the_model_name_changes()
    {
        Assert.Equal(
            """{"model":"backup","messages":[{"role":"user","content":"hi"}],"stream":true}""",
            Change("""{"model":"main","messages":[{"role":"user","content":"hi"}],"stream":true}"""));
    }

    [Theory]
    [InlineData("""{"model":"backup"}""")]
    [InlineData("""{"messages":[]}""")]
    [InlineData("""[1,2]""")]
    [InlineData("not json")]
    public void Other_requests_are_left_alone(string body)
    {
        Assert.Null(Change(body));
    }
}
