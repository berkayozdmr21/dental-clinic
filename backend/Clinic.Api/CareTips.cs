namespace Clinic.Api;

/// <summary>İlk kurulum metinleri. Genel bilgilendirmedir; hekimler panelden gözden geçirip düzenlemeli.</summary>
public static class CareTips
{
    public static readonly Dictionary<string, string> Defaults = new()
    {
        ["Muayene"] = "Hekimin önerdiği tedavi planını not al.\nŞikâyetin artarsa beklemeden kliniği ara.",
        ["Diş taşı temizliği"] = "Bir iki gün hafif hassasiyet ya da az kanama olabilir.\nBugün çok sıcak ve çok soğuk yiyeceklerden kaçın.\nDişlerini yumuşak bir fırçayla fırçalamaya devam et.",
        ["Dolgu"] = "Uyuşukluk geçene kadar sıcak içme ve çiğneme; dudağını ısırabilirsin.\nBirkaç gün soğuk ve sıcak hassasiyeti olabilir.\nDolgu yüksek gelirse ya da ağrı sürerse kliniği ara.",
        ["Kanal tedavisi"] = "Birkaç gün basınca karşı hassasiyet olabilir.\nHekimin söyleyene kadar o tarafta sert şeyler çiğneme.\nAğrı kesiciyi yalnızca hekiminin önerdiği şekilde kullan.\nŞişlik ya da ateş olursa hemen kliniği ara.",
        ["Diş beyazlatma"] = "48 saat çay, kahve, kırmızı şarap ve sigaradan uzak dur.\nHassasiyet olabilir; genellikle birkaç günde geçer.",
        ["Ortodonti kontrolü"] = "İlk günlerde hafif ağrı olabilir; yumuşak yiyecekler iyi gelir.\nSert ve yapışkan yiyeceklerden kaçın.\nTel ya da braket koparsa kliniği ara."
    };
}
