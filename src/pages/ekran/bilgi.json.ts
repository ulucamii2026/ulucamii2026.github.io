/**
 * /ekran/bilgi.json — dokunmatik bilgi menüsünün verisi (derleme anında; yalnız dokunmatik kioskta okunur).
 * Karekodlar burada SVG olarak üretilir (`qrcode`): istemci paketine karekod kitaplığı girmez. Kurucu ve kurallar:
 * src/lib/ekran/bilgi.ts. Din görevlisinin telefonu, WhatsApp numarası/kullanıcı adı ve e-postası bu dosyaya hiçbir
 * yoldan girmez; üstelik derleme son kez denetler ve bulgu varsa DURUR.
 */
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import QRCode from 'qrcode';
import { siteAyarlari } from '../../lib/icerik';
import { DINI_GUNLER } from '../../lib/dinigunler';
import { bilgiBulgulari, bilgiGovdesiKur } from '../../lib/ekran/bilgi.ts';

/** Siyah üstüne beyaz, sessiz bölge 2 modül: gece temasında da taranır. */
const karekod = (metin: string): Promise<string> =>
  QRCode.toString(metin, { type: 'svg', errorCorrectionLevel: 'M', margin: 2, color: { dark: '#000000', light: '#ffffff' } });

export const GET: APIRoute = async () => {
  const ayar = await siteAyarlari();
  const vaazlar = (await getCollection('vaazlar')).filter((v) => !v.data.taslak);
  const frVaazlar = (await getCollection('vaazCevirileri')).filter((c) => !c.data.taslak && c.id.startsWith('fr/'));
  const { govde, yukler } = await bilgiGovdesiKur({
    site: {
      adres: ayar.adres,
      telefon: { cami: ayar.telefon.cami },
      eposta: ayar.eposta || 'info@ulucamii.be',
      kursKayitLinki: ayar.kursKayitLinki,
      sosyal: ayar.sosyal,
      banka: ayar.banka,
    },
    vaazlar,
    vaazFrBasligi: (id) => frVaazlar.find((c) => c.id === `fr/${id}`)?.data.baslik,
    diniGunler: DINI_GUNLER.map((d) => ({ tarih: d.tarih, bitis: d.bitis, hicri: d.hicri, tur: d.tur, ad: { tr: d.ad.tr, fr: d.ad.fr } })),
    derleme: new Date().toISOString(),
  }, karekod);
  // Son kapı: din görevlisine ait değerler (site.yaml'dan okunur) menü verisinde ya da karekod metinlerinde bulunursa derleme durur.
  const yasakli = [ayar.telefon.dinGorevlisi, ayar.whatsapp?.numara, ayar.whatsapp?.kullanici, ayar.epostaDinGorevlisi].filter((x): x is string => typeof x === 'string' && x !== '');
  const bulgu = bilgiBulgulari(govde, yukler, yasakli, ayar.telefon.cami);
  if (bulgu.length) throw new Error(`EKRAN BİLGİ MENÜSÜ REDDEDİLDİ: ${bulgu.join('; ')}. Build durduruldu.`);
  return new Response(JSON.stringify(govde), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
