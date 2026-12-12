import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  AWQAT_TABAN,
  araligaGerekMi,
  awqatCek,
  awqatDonustur,
  awqatKimligi,
  saatDilimiFarki,
} from '../scripts/lib/namaz-awqat.mjs';
import {
  AYNA,
  ILCE,
  ILCE_ADI,
  RESMI,
  dogrula,
  resmiSayfaIlceAdi,
  vakitleriBirlestir,
  vakitleriCek,
} from '../scripts/namaz-vakitleri.mjs';

const bekleYok = async () => {};
const KIMLIK = { kullanici: 'ornek-kullanici@example.com', sifre: 'CokGizliSifre!99' };

function awqatKayitlari(baslangic = '2026-12-12', gunSayisi = 10, gmt = 1) {
  const out = [];
  const bas = Date.parse(`${baslangic}T12:00:00Z`);
  for (let i = 0; i < gunSayisi; i++) {
    const iso = new Date(bas + i * 86400000).toISOString().slice(0, 10);
    const [y, a, g] = iso.split('-');
    out.push({
      gregorianDateShort: `${g}.${a}.${y}`,
      hijriDateLong: `${i + 2} Receb 1448`,
      fajr: '06:29',
      sunrise: '08:27',
      dhuhr: '12:38',
      asr: '14:27',
      maghrib: '16:43',
      isha: '18:27',
      greenwichMeanTimeZone: gmt,
    });
  }
  return out;
}

function resmiHtml(ilceAdi = ILCE_ADI, gunSayisi = 8) {
  const satirlar = [];
  for (let i = 0; i < gunSayisi; i++) {
    satirlar.push(`<tr><td>${12 + i} Aralık 2026 Cumartesi</td><td>2 Receb 1448</td><td>06:29</td><td>08:27</td><td>12:38</td><td>14:27</td><td>16:43</td><td>18:27</td></tr>`);
  }
  return `<table><caption>${ilceAdi} İçin Haftalık Namaz Vakitleri</caption>${satirlar.join('')}</table>`;
}

function aynaKayitlari(gunSayisi = 8) {
  return Array.from({ length: gunSayisi }, (_, i) => ({
    MiladiTarihKisa: `${String(12 + i).padStart(2, '0')}.12.2026`,
    HicriTarihUzun: `${2 + i} Receb 1448`,
    Imsak: '06:29',
    Gunes: '08:27',
    Ogle: '12:38',
    Ikindi: '14:27',
    Aksam: '16:43',
    Yatsi: '18:27',
  }));
}

function jsonYanit(url, body, status = 200) {
  return { ok: status >= 200 && status < 300, status, url, json: async () => body, text: async () => JSON.stringify(body) };
}

test('awqatKimligi, araligaGerekMi ve saatDilimiFarki (Europe/Brussels kış/yaz)', () => {
  assert.equal(awqatKimligi({}), null);
  assert.equal(awqatKimligi({ AWQAT_KULLANICI: 'a' }), null);
  assert.deepEqual(awqatKimligi({ AWQAT_KULLANICI: ' a ', AWQAT_SIFRE: 's' }), { kullanici: 'a', sifre: 's' });

  assert.equal(araligaGerekMi(new Date('2026-12-14T02:47:00Z'), {}), true);  // Pazartesi sabah
  assert.equal(araligaGerekMi(new Date('2026-12-14T13:00:00Z'), {}), false); // Pazartesi öğleden sonra
  assert.equal(araligaGerekMi(new Date('2026-12-12T02:47:00Z'), {}), false); // Cumartesi
  assert.equal(araligaGerekMi(new Date('2026-12-12T02:47:00Z'), { AWQAT_ARALIK: '1' }), true);

  assert.equal(saatDilimiFarki('2026-12-12', 'Europe/Brussels'), 1);
  assert.equal(saatDilimiFarki('2026-07-12', 'Europe/Brussels'), 2);
});

test('awqatDonustur: Awqat alanlarını site biçimine çevirir', () => {
  const d = awqatDonustur(awqatKayitlari('2026-12-12', 1)[0]);
  assert.deepEqual(d, {
    tarih: '2026-12-12',
    hicri: '2 Receb 1448',
    imsak: '06:29',
    gunes: '08:27',
    ogle: '12:38',
    ikindi: '14:27',
    aksam: '16:43',
    yatsi: '18:27',
  });
});

test('vakitleriCek: Awqat kimliği varsa birincil kaynak olarak Monthly kullanır', async () => {
  const istekler = [];
  const getir = async (url) => {
    istekler.push(url);
    if (url.endsWith('/Auth/Login')) return jsonYanit(url, { success: true, data: { accessToken: 'tok' } });
    if (url.endsWith(`/api/Place/CityDetail/${ILCE}`)) return jsonYanit(url, { success: true, data: { name: 'M.famenne' } });
    if (url.endsWith(`/api/PrayerTime/Monthly/${ILCE}`)) return jsonYanit(url, { success: true, data: awqatKayitlari() });
    throw new Error('beklenmeyen istek: ' + url);
  };
  const s = await vakitleriCek({ getir, bekle: bekleYok, kimlik: KIMLIK, simdi: () => new Date('2026-12-12T02:47:00Z'), env: {} });
  assert.equal(s.kaynakAdi, 'awqat');
  assert.equal(s.kaynakUc, `${AWQAT_TABAN}/api/PrayerTime/Monthly/${ILCE}`);
  assert.equal(s.gunler.length, 10);
  assert.equal(istekler.length, 3);
});

test('vakitleriCek: Pazartesi sabahı ya da AWQAT_ARALIK=1 iken 90 günlük DateRange ister; düşerse Monthly yedeğine iner', async () => {
  const getirAralik = async (url) => {
    if (url.endsWith('/Auth/Login')) return jsonYanit(url, { success: true, data: { accessToken: 'tok' } });
    if (url.endsWith(`/api/Place/CityDetail/${ILCE}`)) return jsonYanit(url, { success: true, data: { name: ILCE_ADI } });
    if (url.endsWith('/api/PrayerTime/DateRange')) return jsonYanit(url, { success: true, data: awqatKayitlari('2026-12-11', 12) });
    throw new Error('beklenmeyen: ' + url);
  };
  const s1 = await vakitleriCek({ getir: getirAralik, bekle: bekleYok, kimlik: KIMLIK, simdi: () => new Date('2026-12-14T02:47:00Z'), env: {} });
  assert.equal(s1.kaynakAdi, 'awqat');
  assert.equal(s1.kaynakUc, `${AWQAT_TABAN}/api/PrayerTime/DateRange?cityId=${ILCE}`);

  const getirYedek = async (url) => {
    if (url.endsWith('/Auth/Login')) return jsonYanit(url, { success: true, data: { accessToken: 'tok' } });
    if (url.endsWith(`/api/Place/CityDetail/${ILCE}`)) return jsonYanit(url, { success: true, data: { name: ILCE_ADI } });
    if (url.endsWith('/api/PrayerTime/DateRange')) return jsonYanit(url, { success: false, message: 'kota' }, 429);
    if (url.endsWith(`/api/PrayerTime/Monthly/${ILCE}`)) return jsonYanit(url, { success: true, data: awqatKayitlari() });
    throw new Error('beklenmeyen: ' + url);
  };
  const s2 = await vakitleriCek({ getir: getirYedek, bekle: bekleYok, kimlik: KIMLIK, simdi: () => new Date('2026-12-12T02:47:00Z'), env: { AWQAT_ARALIK: '1' } });
  assert.equal(s2.kaynakUc, `${AWQAT_TABAN}/api/PrayerTime/Monthly/${ILCE}`);
});

test('vakitleriCek: Awqat kimliği yoksa veya 429/500 verirse resmî sayfaya, o da düşerse aynaya geçer; üçü de düşerse hata', async () => {
  const getirResmi = async (url) => {
    if (url.startsWith(AWQAT_TABAN)) return jsonYanit(url, { success: false, message: 'kota' }, 429);
    if (url === RESMI) return { ok: true, status: 200, url: RESMI, text: async () => resmiHtml() };
    throw new Error('beklenmeyen: ' + url);
  };
  const r1 = await vakitleriCek({ getir: getirResmi, bekle: bekleYok, kimlik: KIMLIK, env: {} });
  assert.equal(r1.kaynakAdi, 'resmî sayfa');
  assert.equal(r1.kaynakUc, RESMI);

  const rNoCred = await vakitleriCek({ getir: getirResmi, bekle: bekleYok, kimlik: null, env: {} });
  assert.equal(rNoCred.kaynakAdi, 'resmî sayfa');

  const getirAyna = async (url) => {
    if (url.startsWith(AWQAT_TABAN)) return jsonYanit(url, {}, 503);
    if (url === RESMI) return { ok: false, status: 502, url: RESMI };
    if (url === AYNA) return jsonYanit(AYNA, aynaKayitlari());
    throw new Error('beklenmeyen: ' + url);
  };
  const r2 = await vakitleriCek({ getir: getirAyna, bekle: bekleYok, kimlik: KIMLIK, env: {} });
  assert.equal(r2.kaynakAdi, 'ayna');
  assert.equal(r2.kaynakUc, AYNA);

  const getirHic = async () => ({ ok: false, status: 503, url: '', json: async () => ({}), text: async () => '' });
  await assert.rejects(vakitleriCek({ getir: getirHic, bekle: bekleYok, kimlik: KIMLIK, env: {} }), /hiçbir kaynaktan alınamadı/);
});

test('güvenlik: ilçe uyuşmazlığı yedeklere geçmeden durdurur; şifre/kullanıcı hata iletisinden silinir; yabancı yönlendirme reddedilir', async () => {
  const cagrilar = [];
  const getirYanlisIlce = async (url) => {
    cagrilar.push(url);
    if (url.endsWith('/Auth/Login')) return jsonYanit(url, { success: true, data: { accessToken: 'tok' } });
    if (url.endsWith(`/api/Place/CityDetail/${ILCE}`)) return jsonYanit(url, { success: true, data: { name: 'BRUKSEL' } });
    throw new Error('yedek çağrılmamalıydı: ' + url);
  };
  await assert.rejects(vakitleriCek({ getir: getirYanlisIlce, bekle: bekleYok, kimlik: KIMLIK, env: {} }), /artık M\.FAMENNE/);
  assert.equal(cagrilar.length, 2);

  const getirSifreYansit = async (url) => jsonYanit(url, { success: false, message: `giriş reddi: ${KIMLIK.kullanici} / ${KIMLIK.sifre}` }, 401);
  await assert.rejects(
    awqatCek({ ilce: ILCE, ilceAdi: ILCE_ADI, saatDilimi: 'Europe/Brussels' }, { getir: getirSifreYansit, bekle: bekleYok, kimlik: KIMLIK }),
    (e) => {
      assert.ok(!e.message.includes(KIMLIK.sifre), 'şifre hata iletisinde görünmemeli');
      assert.ok(!e.message.includes(KIMLIK.kullanici), 'kullanıcı hata iletisinde görünmemeli');
      return true;
    },
  );

  const getirYabanci = async () => jsonYanit('https://kotu.example.com/Auth/Login', { success: true, data: { accessToken: 'x' } });
  await assert.rejects(
    awqatCek({ ilce: ILCE, ilceAdi: ILCE_ADI, saatDilimi: 'Europe/Brussels' }, { getir: getirYabanci, bekle: bekleYok, kimlik: KIMLIK }),
    /izinli alan dışına/,
  );

  assert.equal(resmiSayfaIlceAdi(resmiHtml('M.FAMENNE')), 'M.FAMENNE');
});

test('vakitleriBirlestir + dogrula: taze gün kazanır, ileri günler korunur', () => {
  const eldeki = awqatKayitlari('2026-12-10', 15).map(awqatDonustur);
  const taze = awqatKayitlari('2026-12-12', 8).map(awqatDonustur);
  taze[0].imsak = '06:30';
  const { gunler, duzeltme } = vakitleriBirlestir(eldeki, taze, '2026-12-12');
  assert.equal(gunler[0].tarih, '2026-12-11');
  assert.equal(gunler.find((g) => g.tarih === '2026-12-12').imsak, '06:30');
  assert.equal(duzeltme, 1);
  assert.doesNotThrow(() => dogrula(gunler, '2026-12-12'));
});

test('namaz-vakitleri.yml: Awqat sırları yalnız çekim adımında ve çevrimdışı testler çekimden önce koşar', () => {
  const yml = readFileSync(new URL('../.github/workflows/namaz-vakitleri.yml', import.meta.url), 'utf8');
  const testIx = yml.indexOf('node --test tests/namaz-vakitleri.test.mjs');
  const cekIx = yml.indexOf('node scripts/namaz-vakitleri.mjs');
  assert.ok(testIx !== -1 && cekIx !== -1 && testIx < cekIx, 'testler çekimden önce koşmalı');
  assert.equal((yml.match(/secrets\.AWQAT_KULLANICI/g) || []).length, 1);
  assert.equal((yml.match(/secrets\.AWQAT_SIFRE/g) || []).length, 1);
  assert.match(yml, /AWQAT_ARALIK: \$\{\{ github\.event_name == 'workflow_dispatch' && '1' \|\| '' \}\}/);
});
