using System.Security.Claims;
using System.Security.Cryptography;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

namespace Clinic.Api;

public class TokenService(SymmetricSecurityKey key)
{
    public const string Issuer = "mine-clinic";

    public string Create(User user) => new JsonWebTokenHandler().CreateToken(new SecurityTokenDescriptor
    {
        Issuer = Issuer,
        Audience = Issuer,
        Expires = DateTime.UtcNow.AddDays(14),
        Subject = new ClaimsIdentity([
            new Claim("sub", user.Id.ToString()),
            new Claim("name", user.FullName),
            new Claim("role", user.Role)
        ]),
        SigningCredentials = new SigningCredentials(key, SecurityAlgorithms.HmacSha256)
    });

    /// <summary>İmza anahtarı kaynak koda yazılmaz; ilk açılışta üretilip diskte saklanır.</summary>
    public static SymmetricSecurityKey LoadOrCreateKey(string folder)
    {
        Directory.CreateDirectory(folder);
        var path = Path.Combine(folder, "jwt.key");
        if (!File.Exists(path)) File.WriteAllBytes(path, RandomNumberGenerator.GetBytes(48));
        return new SymmetricSecurityKey(File.ReadAllBytes(path));
    }
}

public static class UserExtensions
{
    public static int Id(this ClaimsPrincipal user) => int.Parse(user.FindFirstValue("sub")!);
}

public static class Phone
{
    /// <summary>"0 555 111 22 33", "+90555..." gibi yazımları 10 haneye indirir.</summary>
    public static string? Normalize(string? input)
    {
        var digits = new string((input ?? "").Where(char.IsAsciiDigit).ToArray());
        if (digits.Length == 12 && digits.StartsWith("90")) digits = digits[2..];
        if (digits.Length == 11 && digits.StartsWith('0')) digits = digits[1..];
        return digits.Length == 10 && digits[0] == '5' ? digits : null;
    }
}
