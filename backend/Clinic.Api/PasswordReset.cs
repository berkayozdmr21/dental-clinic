using System.Security.Cryptography;
using Microsoft.AspNetCore.Identity;

namespace Clinic.Api;

/// <summary>SMS altyapısı olmadığı için kodu klinik, hastanın kimliğini doğruladıktan sonra elden/telefonla verir.</summary>
public static class PasswordReset
{
    public const int ValidMinutes = 30;
    private const int MaxAttempts = 5;
    private static readonly PasswordHasher<User> Hasher = new();

    public static string Issue(User user, DateTime nowUtc)
    {
        var code = RandomNumberGenerator.GetInt32(1_000_000).ToString("000000");
        user.ResetCodeHash = Hasher.HashPassword(user, code);
        user.ResetCodeExpiresUtc = nowUtc.AddMinutes(ValidMinutes);
        user.ResetAttempts = 0;
        return code;
    }

    /// <summary>Kod doğruysa şifreyi değiştirir. Deneme sayısı değiştiği için çağıran her durumda kaydetmelidir.</summary>
    public static bool TryUse(User user, string code, string newPassword, DateTime nowUtc)
    {
        if (user.ResetCodeHash == "" || user.ResetCodeExpiresUtc < nowUtc || user.ResetAttempts >= MaxAttempts) return false;
        user.ResetAttempts++;
        if (Hasher.VerifyHashedPassword(user, user.ResetCodeHash, code) == PasswordVerificationResult.Failed) return false;
        user.PasswordHash = Hasher.HashPassword(user, newPassword);
        user.ResetCodeHash = "";
        user.ResetCodeExpiresUtc = null;
        return true;
    }
}
