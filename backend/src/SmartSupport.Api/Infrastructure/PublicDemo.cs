using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.Extensions.Options;
using SmartSupport.Infrastructure.Demo;

namespace SmartSupport.Api.Infrastructure;

/// <summary>Refuses an action in the public demo, so visitors can't change what the AI tells the next visitor.</summary>
[AttributeUsage(AttributeTargets.Method)]
public sealed class NotInPublicDemoAttribute : Attribute, IResourceFilter
{
    public void OnResourceExecuting(ResourceExecutingContext context)
    {
        if (!context.HttpContext.RequestServices.GetRequiredService<IOptions<DemoOptions>>().Value.Public) return;
        context.Result = new ObjectResult(new ProblemDetails
        {
            Status = StatusCodes.Status403Forbidden,
            Title = "Help articles are read-only in the public demo."
        })
        { StatusCode = StatusCodes.Status403Forbidden };
    }

    public void OnResourceExecuted(ResourceExecutedContext context) { }
}

public static class PublicDemo
{
    /// <summary>
    /// The live demo runs the website and the API in one container. In the normal setup nginx serves the website,
    /// there is no wwwroot folder here, and this does nothing.
    /// </summary>
    public static bool UseBundledWebsite(this WebApplication app)
    {
        if (!app.Environment.WebRootFileProvider.GetFileInfo("index.html").Exists) return false;

        app.UseDefaultFiles();
        app.UseStaticFiles();
        app.MapFallback("/api/{**path}", () => Results.NotFound()); // an unknown API address must not return the website
        app.MapFallbackToFile("index.html");                        // Angular pages such as /chat
        return true;
    }
}
