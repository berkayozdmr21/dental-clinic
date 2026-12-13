namespace Clinic.Api;

public record PrivacySection(string Heading, string Body);
public record PrivacyText(string Title, List<PrivacySection> Sections);

/// <summary>Web ve mobil aynı metni buradan okur. TASLAK: yayına almadan önce bir hukukçu onaylamalı.</summary>
public static class Privacy
{
    public static PrivacyText For(string clinic, string address, string phone) => new(
        "Kişisel verilerin korunması (taslak)",
        [
            new("Veri sorumlusu", $"{clinic}, {address}."),
            new("Hangi bilgiler tutulur", "Adın soyadın, cep telefonun, randevu bilgilerin (hekim, tedavi, tarih, durum), randevuya yazdığın not ve şikâyet (sağlık verisi), tedavi planın, bekleme listesi kayıtların ve kliniğin senin için tuttuğu notlar."),
            new("Aile üyeleri", "Bir yakının için randevu alırsan onun adı ve randevu bilgileri de senin hesabında tutulur. Bunu yapmaya yetkili olduğunu (örneğin velisi olduğunu) kabul edersin."),
            new("Ne için kullanılır", "Randevunu oluşturmak, onaylamak, hatırlatmak ve tedavi sürecini yürütmek için. Reklam için kullanılmaz."),
            new("Kimlerle paylaşılır", "Yasal zorunluluk dışında üçüncü kişilerle paylaşılmaz. Bilgilerini kliniğin yetkili çalışanları ve hekimin görür."),
            new("Hakların", $"6698 sayılı Kanun'un 11. maddesi uyarınca bilgilerine erişme, düzeltilmesini ya da silinmesini isteme hakkın vardır. Başvuru için: {phone}.")
        ]);
}
