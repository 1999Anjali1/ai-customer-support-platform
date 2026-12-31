using System.Net.Mail;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using SmartSupport.Application.Abstractions;
using SmartSupport.Domain.Common;
using SmartSupport.Domain.Entities;
using SmartSupport.Domain.Enums;

namespace SmartSupport.Application.Accounts;

public record SignUpRequest(string? FullName, string? Email, string? Password, string? PlanCode, string? Language);

/// <summary>
/// Opens an account for a new customer: a login, a mobile line on the chosen plan and the first bill.
/// The role is fixed here. Nobody can become an agent or admin by signing up.
/// </summary>
public sealed partial class SignUpService(IAppDbContext db)
{
    public const int MinPasswordLength = 8;
    public const int MaxPasswordLength = 128; // hashing a huge password would cost a lot of CPU

    /// <param name="hashPassword">Supplied by the API, so this layer never depends on a hashing library.</param>
    public async Task<User> SignUpAsync(SignUpRequest request, Func<User, string, string> hashPassword, CancellationToken ct = default)
    {
        var name = CleanName(request.FullName);
        var email = CleanEmail(request.Email);
        EnsureGoodPassword(request.Password, email);

        if (await db.Users.AnyAsync(u => u.Email == email, ct)) throw EmailTaken();

        var plan = await db.Plans.FirstOrDefaultAsync(p => p.Code == request.PlanCode && p.IsActive, ct)
            ?? throw new DomainException("Please choose one of the available plans.");

        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        var account = new CustomerAccount
        {
            AccountNumber = await NewAccountNumberAsync(ct),
            // Qatar numbers never start with 0, so this can't be a real person's phone.
            MobileNumber = $"+974 00{RandomNumberGenerator.GetInt32(100):00} {RandomNumberGenerator.GetInt32(10_000):0000}",
            FullName = name,
            PlanId = plan.Id,
            Plan = plan
        };
        account.Bills.Add(new Bill
        {
            Period = new DateOnly(today.Year, today.Month, 1),
            AmountQar = plan.MonthlyPriceQar,
            DueDate = today.AddDays(14),
            Status = BillStatus.Unpaid
        });

        var user = new User
        {
            Email = email,
            FullName = name,
            Role = UserRole.Customer,
            PreferredLanguage = request.Language == "ar" ? "ar" : "en",
            CustomerAccountId = account.Id,
            CustomerAccount = account
        };
        user.PasswordHash = hashPassword(user, request.Password!);

        db.CustomerAccounts.Add(account);
        db.Users.Add(user);
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException) when (EmailExists(email))
        {
            throw EmailTaken(); // two sign-ups with the same email at the same moment: the database allows only one
        }
        return user;
    }

    /// <summary>
    /// Letters, spaces and a few name characters only. The name is given to the AI and shown to agents,
    /// so markup and prompt symbols are refused. (Even a strange name can't do harm: every AI tool checks its rules in code.)
    /// </summary>
    internal static string CleanName(string? value)
    {
        var name = Spaces().Replace(value?.Trim() ?? "", " ");
        if (name.Length is < 2 or > 60)
            throw new DomainException("Please enter your name (2 to 60 characters).");
        if (!NamePattern().IsMatch(name))
            throw new DomainException("A name can have letters, spaces, hyphens, apostrophes and full stops only.");
        return name;
    }

    internal static string CleanEmail(string? value)
    {
        var email = value?.Trim().ToLowerInvariant() ?? "";
        if (email.Length > 200 || !MailAddress.TryCreate(email, out var parsed) || parsed.Address != email || !parsed.Host.Contains('.'))
            throw new DomainException("Please enter a valid email address.");
        return email;
    }

    internal static void EnsureGoodPassword(string? password, string email)
    {
        if (password is null || password.Length < MinPasswordLength)
            throw new DomainException($"The password needs at least {MinPasswordLength} characters.");
        if (password.Length > MaxPasswordLength)
            throw new DomainException($"The password can have at most {MaxPasswordLength} characters.");
        if (password.Distinct().Count() < 4 || password.Equals(email, StringComparison.OrdinalIgnoreCase) || Common.Contains(password))
            throw new DomainException("This password is too easy to guess. Please choose another one.");
    }

    private static readonly HashSet<string> Common = new(StringComparer.OrdinalIgnoreCase)
    {
        "password", "password1", "password123", "passw0rd", "12345678", "123456789", "1234567890", "qwertyuiop", "qwerty123", "iloveyou"
    };

    private async Task<string> NewAccountNumberAsync(CancellationToken ct)
    {
        while (true)
        {
            var number = $"SA-{RandomNumberGenerator.GetInt32(200_000, 1_000_000)}";
            if (!await db.CustomerAccounts.AnyAsync(a => a.AccountNumber == number, ct)) return number;
        }
    }

    private bool EmailExists(string email) => db.Users.AsNoTracking().Any(u => u.Email == email);

    private static DomainException EmailTaken() => new("There is already an account with this email. Please sign in.");

    [GeneratedRegex(@"\s+")]
    private static partial Regex Spaces();

    [GeneratedRegex(@"^[\p{L}\p{M}][\p{L}\p{M} .'’-]*$")]
    private static partial Regex NamePattern();
}
