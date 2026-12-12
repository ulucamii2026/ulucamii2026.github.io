import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { parse } from 'yaml';
import QRCode from 'qrcode';
import {
  BAGIS_METNI, BOSTA_KAPANMA_MS, SITE_KOKU, VAKIF_HIZMETLERI_TANIM, adresGuvenliMi, bilgiBulgulari, bilgiGecerli, bilgiGovdesiKur, epcYuku, etkinMenuKutulari, haftalikGunler, iletisimBloku,
  karekodListesi, menuGorunsunMu, siradakiAnahtari, sonVaaz, svgGuvenliMi, vaazAdresi, vakitGirdiMi, yaklasanDiniGunler,
} from '../src/lib/ekran/bilgi.ts';
import { DINI_GUNLER } from '../src/lib/dinigunler.ts';

/* Dokunmatik bilgi menüsünün saf mantığı (src/lib/ekran/bilgi.ts) ve derleme verisi. Gerçek site.yaml ve gerçek vaaz/dinî gün
   verisi okunur: din görevlisine ait değerler kodda YAZILMAZ, site.yaml'dan alınır. */
const oku = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const SITE = parse(oku('src/content/ayarlar/site.yaml')).site;
const girdi = { adres: SITE.adres, telefon: { cami: SITE.telefon.cami }, eposta: SITE.eposta, kursKayitLinki: SITE.kursKayitLinki, sosyal: SITE.sosyal, banka: SITE.banka };
const YASAKLI = [SITE.telefon.dinGorevlisi, SITE.whatsapp.numara, SITE.whatsapp.kullanici, SITE.epostaDinGorevlisi];
const qrUret = (m) => QRCode.toString(m, { type: 'svg', errorCorrectionLevel: 'M', margin: 2, color: { dark: '#000000', light: '#ffffff' } });

function vaazlari() {
  const dizin = new URL('../src/content/vaazlar/', import.meta.url);
  return readdirSync(dizin).filter((f) => f.endsWith('.md')).map((f) => {
    const on = readFileSync(new URL(f, dizin), 'utf8').split('---')[1];
    const m = parse(on);
    return { id: f.replace(/\.md$/, ''), data: { baslik: m.baslik, tarih: m.tarih, taslak: m.taslak === true } };
  });
}

test('EPC karekod metni birebir: EPC069-12 sürüm 002, UTF-8, SCT, tutar ve amaç boş, serbest metin «Don / Bağış»', () => {
  const banka = { iban: 'BE02 7320 0173 5240', bic: 'CREGBEBB', banka: 'CBC Banque', hesapAdi: 'Communauté Turque de la Mosquée' };
  assert.equal(
    epcYuku(banka),
    ['BCD', '002', '1', 'SCT', 'CREGBEBB', 'Communaute Turque de la Mosquee', 'BE02732001735240', '', '', '', 'Don / Bağış'].join('\n'),
  );
  const satirlar = epcYuku(banka).split('\n');
  assert.equal(satirlar.length, 11);
  assert.equal(satirlar[7], '', 'tutar boş: bağışçı yazar');
  assert.equal(satirlar[8], '', 'amaç kodu boş');
  assert.equal(satirlar[9], '', 'yapılandırılmış referans boş');
  assert.equal(satirlar[10], BAGIS_METNI);
  assert.ok(!epcYuku(banka).endsWith('\n'), 'sonda satır sonu yok');
  assert.ok(Buffer.byteLength(epcYuku(banka)) <= 331, 'EPC en çok 331 bayt');
  // Gerçek ayarla da aynı biçim; hesap adı en çok 70 karakter, IBAN boşluksuz.
  const canli = epcYuku(SITE.banka).split('\n');
  assert.deepEqual(canli.slice(0, 4), ['BCD', '002', '1', 'SCT']);
  assert.equal(canli[4], SITE.banka.bic);
  assert.equal(canli[6], SITE.banka.iban.replace(/\s+/g, ''));
});

test('EPC karekodu hata düzeltme M ile üretilir ve metni taşır', async () => {
  const metin = epcYuku(SITE.banka);
  const q = QRCode.create(metin, { errorCorrectionLevel: 'M' });
  assert.equal(q.errorCorrectionLevel.bit, 0, 'M düzeyi (bit 0)');
  assert.ok(svgGuvenliMi(await qrUret(metin)));
});

test('düğme yalnız dokunmatik kioskta: dokunma ≥ 2 ve kaba işaretçi ya da dokunma=1; kişisel kipte asla', () => {
  const g = (o) => menuGorunsunMu({ dokunmaNoktasi: 0, kabaIsaretci: false, dokunmaParametresi: false, kisiselKip: false, ...o });
  assert.equal(g({}), false, 'TV: dokunmatik yok');
  assert.equal(g({ dokunmaNoktasi: 5, kabaIsaretci: true }), true);
  assert.equal(g({ dokunmaNoktasi: 1, kabaIsaretci: true }), false, 'tek dokunma noktası yetmez');
  assert.equal(g({ dokunmaNoktasi: 5, kabaIsaretci: false }), false, 'dokunmatik ama kaba işaretçi değil');
  assert.equal(g({ dokunmaParametresi: true }), true, 'dokunma=1 (testler)');
  assert.equal(g({ dokunmaParametresi: true, kisiselKip: true }), false, 'kip=dokunmatik: menü yok');
  assert.equal(g({ dokunmaNoktasi: 5, kabaIsaretci: true, kisiselKip: true }), false);
  // giriş kioskü: WebView kaba işaretçi bildirmese de dikey + çoklu dokunma yeter; aynı kimlikli giriş TV'si düğme almaz
  assert.equal(g({ girisEkrani: true, dikey: true, dokunmaNoktasi: 2, kabaIsaretci: false }), true, 'giriş kioskü (any-pointer: coarse yanlış)');
  assert.equal(g({ girisEkrani: true, dikey: true, dokunmaNoktasi: 1 }), false, 'tek nokta (sahte dokunma) yetmez');
  assert.equal(g({ girisEkrani: true, dikey: true, dokunmaNoktasi: 0 }), false, 'giriş ekranı ama dokunmatik yok');
  assert.equal(g({ girisEkrani: true, dikey: false, dokunmaNoktasi: 2 }), false, 'yatay giriş TV\'si');
  assert.equal(g({ girisEkrani: true, dikey: true, dokunmaNoktasi: 2, kisiselKip: true }), false);
  assert.equal(g({ girisEkrani: false, dikey: true, dokunmaNoktasi: 2, kabaIsaretci: false }), false, 'başka ekranda kaba işaretçi şartı sürer');
});

test('boşta kapanma 60 sn', () => assert.equal(BOSTA_KAPANMA_MS, 60_000));

const gun = (tarih) => ({ tarih, hicri: 'x', imsak: '06:00', gunes: '08:00', ogle: '12:30', ikindi: '14:30', aksam: '16:40', yatsi: '18:10' });

test('haftalık tablo: bugünden başlayan 7 gün, eldeki gün azsa olan; geçmiş günler girmez', () => {
  const tum = ['2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'].map(gun);
  assert.deepEqual(haftalikGunler(tum, '2026-12-06').map((g) => g.tarih), ['2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12']);
  assert.deepEqual(haftalikGunler(tum, '2026-12-12').map((g) => g.tarih), ['2026-12-12', '2026-12-13'], 'eldeki kadar');
  assert.deepEqual(haftalikGunler(tum, '2027-01-01'), []);
  assert.deepEqual(haftalikGunler(null, '2026-12-06'), []);
  // Sıra karışık gelse de tarihe göre dizilir; saat değerleri aynen aktarılır (hesaplanmaz).
  const g = haftalikGunler([gun('2026-12-08'), gun('2026-12-07')], '2026-12-07');
  assert.deepEqual(g.map((x) => x.tarih), ['2026-12-07', '2026-12-08']);
  assert.equal(g[0].ogle, '12:30');
});

test('dinî günler: bugünden sonrakiler, bayram bitişine dek listede kalır', () => {
  const l = yaklasanDiniGunler(DINI_GUNLER, '2026-12-06', 3);
  assert.equal(l.length, 3);
  assert.equal(l[0].tarih, '2026-12-10');
  const bayram = yaklasanDiniGunler(DINI_GUNLER, '2027-03-10', 1);
  assert.equal(bayram[0].bitis, '2027-03-11', 'bayramın ikinci günü hâlâ listede');
  assert.ok(yaklasanDiniGunler(DINI_GUNLER, '2027-03-12', 1)[0].tarih > '2027-03-11');
  assert.deepEqual(yaklasanDiniGunler(null, '2026-12-06'), []);
});

test('son Cuma vaazı: en yeni tarihli yayımlanmış vaaz; taslak ve tarihsiz atlanır', () => {
  const v = (id, tarih, taslak = false) => ({ id, data: { baslik: id.toUpperCase(), tarih, taslak } });
  assert.deepEqual(sonVaaz([v('a', '2026-11-27'), v('b', new Date('2026-12-04')), v('c', '2026-12-11', true), v('d', undefined)]), { id: 'b', baslik: 'B', tarih: '2026-12-04' });
  assert.equal(sonVaaz([v('d', undefined)]), null);
  assert.equal(sonVaaz([]), null);
  const canli = sonVaaz(vaazlari());
  assert.ok(canli, 'depoda tarihli vaaz var');
  assert.ok(existsSync(new URL('../src/pages/[lang]/vaaz/[slug].astro', import.meta.url)), 'vaaz sayfa yolu');
  assert.equal(vaazAdresi(canli.id), `${SITE_KOKU}/tr/vaaz/${canli.id}/`);
});

test('karekod listesi: site, kayıt, Facebook, WhatsApp topluluğu; kişisel WhatsApp ya da http bağlantısı girmez', () => {
  const l = karekodListesi(girdi);
  assert.deepEqual(l.map((k) => k.id), ['site', 'kayit', 'facebook', 'whatsapp']);
  assert.equal(l[0].adres, SITE_KOKU + '/');
  assert.equal(l[1].adres, SITE.kursKayitLinki);
  for (const k of l) { assert.ok(k.ad.tr && k.ad.fr, 'TR ve FR etiket'); assert.ok(adresGuvenliMi(k.adres)); }
  const kotu = karekodListesi({ ...girdi, kursKayitLinki: 'http://x.example/', sosyal: { facebook: 'https://wa.me/32400000000', whatsappTopluluk: 'tel:+32400000000' } });
  assert.deepEqual(kotu.map((k) => k.id), ['site']);
});

test('iletişim: yalnız adres, genel e-posta, cami hattı ve site', () => {
  const i = iletisimBloku(girdi);
  assert.deepEqual(Object.keys(i).sort(), ['adres', 'eposta', 'site', 'telefon']);
  assert.equal(i.telefon, '+32 472 98 50 73');
  assert.equal(i.eposta, 'info@ulucamii.be');
  assert.equal(i.adres.length, 3);
});

test('vakit anahtarı: sıradaki vakit değişince menü kapanır; ilk değer ve boşluk kapatmaz', () => {
  const g = (vakit, yarinMi = false) => ({ siradaki: { vakit, saat: '12:00', kalanDk: 5, yarinMi } });
  assert.equal(siradakiAnahtari(null), null);
  assert.equal(siradakiAnahtari({ siradaki: null }), null);
  assert.equal(siradakiAnahtari(g('ogle')), 'ogle|bugun');
  assert.equal(siradakiAnahtari(g('imsak', true)), 'imsak|yarin');
  assert.equal(vakitGirdiMi(null, 'ogle|bugun'), false);
  assert.equal(vakitGirdiMi('ogle|bugun', 'ogle|bugun'), false);
  assert.equal(vakitGirdiMi('ogle|bugun', 'ikindi|bugun'), true);
  assert.equal(vakitGirdiMi('ogle|bugun', null), false);
});

test('karekod SVG doğrulaması: betik, olay, bağlantı ve yabancı etiket reddedilir', async () => {
  assert.equal(svgGuvenliMi(await qrUret('https://www.ulucamii.be/')), true);
  for (const kotu of ['<svg><script>x</script></svg>', '<svg onload="x()"></svg>', '<svg><a href="x"></a></svg>', '<div></div>', '<svg><image/></svg>', '<svg><use xlink:href="#a"/></svg>', 5, null]) {
    assert.equal(svgGuvenliMi(kotu), false, String(kotu));
  }
});

async function canliGovde() {
  return bilgiGovdesiKur({
    site: girdi,
    vaazlar: vaazlari(),
    vaazFrBasligi: () => 'Titre de test',
    diniGunler: DINI_GUNLER.map((d) => ({ tarih: d.tarih, bitis: d.bitis, hicri: d.hicri, tur: d.tur, ad: { tr: d.ad.tr, fr: d.ad.fr } })),
    derleme: '2026-12-06T00:00:00.000Z',
  }, qrUret);
}

test('yayımlanan menü verisi: şekil, dört karekod, vaaz, dinî günler, vakıf hizmetleri ve istemci doğrulaması', async () => {
  const { govde, yukler } = await canliGovde();
  assert.deepEqual(Object.keys(govde).sort(), ['bagis', 'derleme', 'diniGunler', 'iletisim', 'karekodlar', 'vaaz', 'vakifHizmetleri']);
  assert.deepEqual(Object.keys(govde.bagis).sort(), ['banka', 'bic', 'hesapAdi', 'iban', 'qr']);
  assert.equal(govde.karekodlar.length, 4);
  assert.equal(govde.vakifHizmetleri.length, VAKIF_HIZMETLERI_TANIM.length);
  assert.deepEqual(yukler.vakif, VAKIF_HIZMETLERI_TANIM.map((v) => v.adres));
  assert.equal(yukler.bagis, epcYuku(SITE.banka));
  assert.equal(govde.vaaz.adres, yukler.vaaz);
  assert.equal(govde.vaaz.baslik.fr, 'Titre de test');
  assert.equal(govde.diniGunler.length, DINI_GUNLER.length);
  for (const d of govde.diniGunler) assert.deepEqual(Object.keys(d).filter((k) => !['bitis'].includes(k)).sort(), ['ad', 'hicri', 'tarih', 'tur']);
  assert.equal(bilgiGecerli(govde), true);
  assert.equal(bilgiGecerli({ ...govde, bagis: { ...govde.bagis, qr: '<svg onload="x"></svg>' } }), false);
  assert.equal(bilgiGecerli({ ...govde, vakifHizmetleri: [{ ...govde.vakifHizmetleri[0], adres: 'http://tdv.org/' }] }), false);
  assert.equal(bilgiGecerli({ ...govde, vakifHizmetleri: [{ ...govde.vakifHizmetleri[0], qr: '<svg><script/></svg>' }] }), false);
  assert.equal(bilgiGecerli({ ...govde, karekodlar: 'yok' }), false);
  assert.equal(bilgiGecerli(null), false);
  // Karekodlar siyah/beyaz: gece temasında da taranır.
  assert.match(govde.bagis.qr, /#000000/);
  assert.match(govde.bagis.qr, /#ffffff/);
});

test('GİZLİLİK: menü verisinde ve karekod metinlerinde din görevlisine ait hiçbir değer yok; cami hattı dışında telefon yok', async () => {
  const { govde, yukler } = await canliGovde();
  assert.deepEqual(bilgiBulgulari(govde, yukler, YASAKLI, SITE.telefon.cami), []);
  const metin = JSON.stringify(govde);
  for (const y of YASAKLI) {
    assert.ok(!metin.includes(y), 'ham değer yok');
    const rakam = y.replace(/\D+/g, '');
    if (rakam.length >= 7) assert.ok(!metin.replace(/\D+/g, '').includes(rakam), 'rakam dizisi yok');
  }
  assert.ok(!/wa\.me|tel:|api\.whatsapp/i.test(metin + JSON.stringify(yukler)));
  // Bulunan her telefon biçimi cami hattıdır.
  for (const t of (metin + JSON.stringify(yukler)).match(/\+\s?\d[\d\s().-]{6,}\d/g) || []) assert.equal(t.replace(/\D+/g, ''), SITE.telefon.cami.replace(/\D+/g, ''));
  assert.ok(metin.includes(SITE.telefon.cami), 'cami hattı var');
});

test('GİZLİLİK denetiminin kendisi çalışır: sızıntı örnekleri yakalanır (negatif kontrol)', async () => {
  const { govde, yukler } = await canliGovde();
  const imam = SITE.telefon.dinGorevlisi;
  const kopya = (f) => f(JSON.parse(JSON.stringify(govde)));
  const metinde = kopya((g) => { g.iletisim.adres.push(imam); return g; });
  assert.ok(bilgiBulgulari(metinde, yukler, YASAKLI, SITE.telefon.cami).length > 0, 'ham numara metinde');
  const bicimli = kopya((g) => { g.iletisim.adres.push(imam.replace(/\s+/g, '')); return g; });
  assert.ok(bilgiBulgulari(bicimli, yukler, YASAKLI, SITE.telefon.cami).length > 0, 'boşluksuz numara');
  assert.ok(bilgiBulgulari(govde, { ...yukler, karekodlar: ['https://wa.me/' + imam.replace(/\D+/g, '')] }, YASAKLI, SITE.telefon.cami).length > 0, 'karekoda wa.me');
  assert.ok(bilgiBulgulari(govde, { ...yukler, vaaz: 'tel:' + imam }, YASAKLI, SITE.telefon.cami).length > 0, 'karekoda tel:');
  assert.ok(bilgiBulgulari({ x: '+32 400 00 00 00' }, null, YASAKLI, SITE.telefon.cami).length > 0, 'başka telefon');
  assert.ok(bilgiBulgulari({ x: SITE.epostaDinGorevlisi }, null, YASAKLI, SITE.telefon.cami).length > 0, 'din görevlisi e-postası');
  assert.ok(bilgiBulgulari({ x: SITE.whatsapp.kullanici }, null, YASAKLI, SITE.telefon.cami).length > 0, 'WhatsApp kullanıcı adı');
  assert.deepEqual(bilgiBulgulari({ x: SITE.telefon.cami }, null, YASAKLI, SITE.telefon.cami), [], 'cami hattı serbest');
});

test('GİZLİLİK: derlenmiş dist/ekran/bilgi.json (varsa) temiz ve istemcice geçerli', { skip: !existsSync(new URL('../dist/ekran/bilgi.json', import.meta.url)) && 'dist yok — önce `npm run build`' }, () => {
  const govde = JSON.parse(oku('dist/ekran/bilgi.json'));
  assert.deepEqual(bilgiBulgulari(govde, null, YASAKLI, SITE.telefon.cami), []);
  assert.equal(bilgiGecerli(govde), true);
  assert.equal(govde.iletisim.telefon, SITE.telefon.cami);
  for (const y of YASAKLI) assert.ok(!oku('dist/ekran/bilgi.json').includes(y));
});

test('menü kodu istemci paketine karekod kitaplığı sokmaz; bilgi.json önbellek listesinde', () => {
  for (const d of ['src/ekran/bilgi-menu.ts', 'src/lib/ekran/bilgi.ts', 'src/ekran/main.ts']) assert.doesNotMatch(oku(d), /from\s+['"]qrcode['"]/, d);
  assert.ok(JSON.parse(oku('src/ekran/kabuk.json')).includes('/ekran/bilgi.json'));
  if (existsSync(new URL('../public/ekran/ekran.js', import.meta.url))) assert.doesNotMatch(oku('public/ekran/ekran.js'), /errorCorrectionLevel|QRCode/);
});

test('platform camisi bilgi.json: iletisim ve bagis null iken geçerli; etkinMenuKutulari vakifHizmetleri varsa 4, yoksa 3 kutu verir', async () => {
  const platform = {
    derleme: '2026-12-12T00:00:00.000Z',
    iletisim: null,
    bagis: null,
    karekodlar: [],
    vaaz: null,
    diniGunler: DINI_GUNLER.map((d) => ({ tarih: d.tarih, ...(d.bitis ? { bitis: d.bitis } : {}), hicri: d.hicri, tur: d.tur, ad: { tr: d.ad.tr, fr: d.ad.fr } })),
  };
  assert.equal(bilgiGecerli(platform), true);
  assert.equal(bilgiGecerli({ ...platform, iletisim: undefined }), false, 'undefined reddedilir');
  assert.equal(bilgiGecerli({ ...platform, bagis: undefined }), false, 'undefined reddedilir');
  assert.equal(bilgiGecerli({ ...platform, iletisim: 'bozuk' }), false);
  assert.equal(bilgiGecerli({ ...platform, bagis: {} }), false);
  assert.deepEqual(etkinMenuKutulari(null), ['vakit', 'duyuru', 'din', 'vakif', 'bagis', 'kare', 'vaaz', 'iletisim']);
  assert.deepEqual(etkinMenuKutulari(platform), ['vakit', 'duyuru', 'din']);
  const { govde } = await canliGovde();
  assert.deepEqual(etkinMenuKutulari({ ...platform, vakifHizmetleri: govde.vakifHizmetleri }), ['vakit', 'duyuru', 'din', 'vakif']);
  assert.deepEqual(etkinMenuKutulari(govde), ['vakit', 'duyuru', 'din', 'vakif', 'bagis', 'kare', 'vaaz', 'iletisim']);
});
