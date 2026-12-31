using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.Extensions.Options;
using Scalar.AspNetCore;
using SmartSupport.Api.Auth;
using SmartSupport.Api.Hubs;
using SmartSupport.Api.Infrastructure;
using SmartSupport.Api.Mcp;
using SmartSupport.Application;
using SmartSupport.Application.Abstractions;
using SmartSupport.Infrastructure;
using SmartSupport.Infrastructure.Demo;
using SmartSupport.Infrastructure.Persistence;

var builder = WebApplication.CreateBuilder(args);

// ---------------------------------------------------------------- layers
builder.Services
    .AddApplication()
    .AddInfrastructure(builder.Configuration);

// ---------------------------------------------------------------- auth (JWT)
var jwtSection = builder.Configuration.GetSection(JwtOptions.Section);
builder.Services.Configure<JwtOptions>(jwtSection);
var jwt = jwtSection.Get<JwtOptions>() ?? new JwtOptions();
if (jwt.Key.Length < 32)
    throw new InvalidOperationException("Jwt:Key must be at least 32 characters. Set the Jwt__Key environment variable.");

builder.Services.AddSingleton<JwtTokenService>();
builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.MapInboundClaims = false; // keep "sub", "role", "name" as they are in the token
        options.TokenValidationParameters = jwt.Validation(jwt.Audience);

        // Browsers can't send headers on WebSockets, so SignalR passes the token in the query string.
        options.Events = new JwtBearerEvents
        {
            OnMessageReceived = context =>
            {
                var token = context.Request.Query["access_token"];
                if (!string.IsNullOrEmpty(token) && context.HttpContext.Request.Path.StartsWithSegments("/hubs"))
                    context.Token = token;
                return Task.CompletedTask;
            }
        };
    })
    .AddJwtBearer(McpSetup.Scheme, options => // read-only keys for other AI apps, only valid at /mcp
    {
        options.MapInboundClaims = false;
        options.TokenValidationParameters = jwt.Validation(jwt.McpAudience);
    });
builder.Services.AddAuthorization();
builder.Services.AddCustomerMcpServer();

// ---------------------------------------------------------------- web
builder.Services.AddControllers()
    .AddJsonOptions(o => o.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter()));

builder.Services.AddSignalR()
    .AddJsonProtocol(o => o.PayloadSerializerOptions.Converters.Add(new JsonStringEnumConverter()));
builder.Services.AddSingleton<ISupportNotifier, SignalRSupportNotifier>();
builder.Services.AddSingleton<ChatRateLimiter>();

builder.Services.AddOpenApi();
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<ApiExceptionHandler>();
builder.Services.AddHealthChecks();

var allowedOrigins = builder.Configuration.GetSection("Cors:Origins").Get<string[]>() ?? ["http://localhost:4200"];
builder.Services.AddCors(o => o.AddPolicy("frontend", p => p
    .WithOrigins(allowedOrigins)
    .AllowAnyHeader()
    .AllowAnyMethod()
    .AllowCredentials()));

builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    // Per address, so one visitor can't lock everybody else out.
    o.AddPolicy("login", context => RateLimitPartition.GetFixedWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 10, Window = TimeSpan.FromMinutes(1) }));
    o.AddPolicy("signup", context => RateLimitPartition.GetFixedWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 10, Window = TimeSpan.FromMinutes(10) }));
});

var app = builder.Build();
var demo = app.Services.GetRequiredService<IOptions<DemoOptions>>().Value;

// ---------------------------------------------------------------- database + demo data
using (var scope = app.Services.CreateScope())
{
    var database = scope.ServiceProvider.GetRequiredService<DbInitializer>();
    await database.InitializeAsync();
    if (demo.Public) await database.ResetDemoAsync(); // every visitor session starts clean
}

// ---------------------------------------------------------------- pipeline
app.UseExceptionHandler();

app.MapOpenApi();
app.MapScalarApiReference(); // interactive API docs at /scalar

app.UseCors("frontend");
app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();

app.MapControllers();
app.MapHub<SupportHub>("/hubs/support");
app.MapCustomerMcpServer(); // /mcp
app.MapHealthChecks("/health");
app.MapGet("/api/demo", () => new { isPublic = demo.Public }).ExcludeFromDescription();
if (!app.UseBundledWebsite())
    app.MapGet("/", () => Results.Redirect("/scalar")).ExcludeFromDescription();

app.Run();

public partial class Program;
