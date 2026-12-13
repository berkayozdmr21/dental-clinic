using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using Clinic.Api;
using Clinic.Api.Endpoints;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;

var builder = WebApplication.CreateBuilder(args);
var dataFolder = Path.Combine(builder.Environment.ContentRootPath, "App_Data");
var key = TokenService.LoadOrCreateKey(dataFolder);

builder.Services.AddDbContext<ClinicDb>(o => o.UseSqlite(
    builder.Configuration.GetConnectionString("Clinic") ?? $"Data Source={Path.Combine(dataFolder, "clinic.db")}"));
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<ClinicClock>();
builder.Services.AddSingleton<BookingLock>();
builder.Services.AddSingleton<ClinicEvents>();
builder.Services.AddSingleton(new TokenService(key));
builder.Services.AddScoped<BookingService>();
builder.Services.AddHostedService<DailyBackup>();
builder.Services.ConfigureHttpJsonOptions(o => o.SerializerOptions.Converters.Add(new JsonStringEnumConverter()));

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer(o =>
{
    o.MapInboundClaims = false;
    o.TokenValidationParameters = new TokenValidationParameters
    {
        ValidIssuer = TokenService.Issuer,
        ValidAudience = TokenService.Issuer,
        IssuerSigningKey = key,
        NameClaimType = "name",
        RoleClaimType = "role"
    };
});
builder.Services.AddAuthorization();
builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = 429;
    o.AddPolicy("auth", http => RateLimitPartition.GetFixedWindowLimiter(
        http.Connection.RemoteIpAddress?.ToString() ?? "local",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 20, Window = TimeSpan.FromMinutes(1) }));
});

var app = builder.Build();

using (var scope = app.Services.CreateScope())
    await Seed.RunAsync(scope.ServiceProvider.GetRequiredService<ClinicDb>(), app.Configuration);

// İş kuralı hataları Türkçe mesajla döner.
app.Use(async (context, next) =>
{
    try { await next(); }
    catch (BookingException ex)
    {
        context.Response.StatusCode = ex.Status;
        await context.Response.WriteAsJsonAsync(new { error = ex.Message });
    }
});
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();

var api = app.MapGroup("/api");
api.MapPublic();
api.MapPatient();
api.MapAdmin();
api.MapDesk();
api.MapWaitlist();
api.MapGet("/events", (HttpContext http, ClinicEvents events, IHostApplicationLifetime life) =>
    events.StreamAsync(http, life.ApplicationStopping));

app.Run();
