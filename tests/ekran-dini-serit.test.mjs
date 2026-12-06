import test from 'node:test';
import assert from 'node:assert/strict';
import { diniSerit, diniGunleriAkisa, YEDEK_AKSAM_DK, YEDEK_IMSAK_DK } from '../src/lib/ekran/diniSerit.ts';
import { DINI_GUNLER } from '../src/lib/dinigunler.ts';
import { brukselTarih } from '../src/lib/namaz.ts';

/* Dinî gün şeridi: saf metin kuralları (src/lib/ekran/diniSerit.ts). Zamanlar Brüksel duvar saatiyle verilir. */
const an = (tarih, hm) => brukselTarih(tarih, hm);
const NB = ' ';
const vakit = (tarih, imsak, aksam) => ({ tarih, hicri: '', imsak, gunes: '08:00', ogle: '12:30', ikindi: '14:20', aksam, yatsi: '18:20' });
const GUNLER = [vakit('2026-12-09', '06:26', '16:43'), vakit('2026-12-10', '06:27', '16:43'), vakit('2026-12-11', '06:28', '16:43'), vakit('2026-12-12', '06:29', '16:43')];

const REGAIB = { tarih: '2026-12-10', tur: 'kandil', ad: { tr: 'Regaib Kandili', fr: 'Nuit de Raghaïb' } };
const UC_AY = { tarih: '2026-12-10', tur: 'gun', ad: { tr: 'Üç Ayların Başlangıcı', fr: 'Début des trois mois bénis' } };
const BAYRAM = { tarih: '2027-03-09', bitis: '2027-03-11', tur: 'bayram', ad: { tr: 'Ramazan Bayramı', fr: 'Aïd al-Fitr' } };
const AKIS = diniGunleriAkisa(DINI_GUNLER, '2026-12-06');

test('kandil: bir önceki gün bütün gün «Yarın akşam»', () => {
  for (const hm of ['00:00', '09:00', '23:59']) {
    assert.deepEqual(diniSerit([REGAIB], an('2026-12-09', hm), GUNLER), { tr: 'Yarın akşam Regaib Kandili', fr: `Demain soir${NB}: Nuit de Raghaïb` });
  }
});

test('kandil günü akşama dek «Bu akşam», akşamla birlikte «Bu gece» (Diyanet akşam vakti 16:43)', () => {
  assert.equal(diniSerit([REGAIB], an('2026-12-10', '08:00'), GUNLER).tr, 'Bu akşam Regaib Kandili');
  assert.equal(diniSerit([REGAIB], an('2026-12-10', '16:42'), GUNLER).tr, 'Bu akşam Regaib Kandili');
  assert.deepEqual(diniSerit([REGAIB], an('2026-12-10', '16:43'), GUNLER), { tr: 'Bu gece Regaib Kandili — Kandiliniz mübarek olsun', fr: `Cette nuit${NB}: Nuit de Raghaïb — Nuit bénie` });
  assert.equal(diniSerit([REGAIB], an('2026-12-10', '23:59'), GUNLER).tr, 'Bu gece Regaib Kandili — Kandiliniz mübarek olsun');
});

test('kandil gecesi gece yarısını aşar ve ertesi günün imsakında biter', () => {
  assert.equal(diniSerit([REGAIB], an('2026-12-11', '00:30'), GUNLER).tr, 'Bu gece Regaib Kandili — Kandiliniz mübarek olsun');
  assert.equal(diniSerit([REGAIB], an('2026-12-11', '06:27'), GUNLER).tr, 'Bu gece Regaib Kandili — Kandiliniz mübarek olsun');
  assert.equal(diniSerit([REGAIB], an('2026-12-11', '06:28'), GUNLER), null); // 11 Aralık imsakı 06:28
  assert.equal(diniSerit([REGAIB], an('2026-12-11', '12:00'), GUNLER), null);
  assert.equal(diniSerit([REGAIB], an('2026-12-12', '00:30'), GUNLER), null);
});

test('kandilden iki gün önce şerit yok', () => {
  assert.equal(diniSerit([REGAIB], an('2026-12-08', '12:00'), GUNLER), null);
});

test('vakit yokken yedek: 17:00\'ye dek «Bu akşam», 17:00\'den ertesi 06:00\'ya dek «Bu gece»', () => {
  assert.equal(YEDEK_AKSAM_DK, 17 * 60);
  assert.equal(YEDEK_IMSAK_DK, 6 * 60);
  for (const gunler of [null, [], [vakit('2026-12-20', '06:00', '16:00')]]) {
    assert.equal(diniSerit([REGAIB], an('2026-12-10', '16:59'), gunler).tr, 'Bu akşam Regaib Kandili');
    assert.match(diniSerit([REGAIB], an('2026-12-10', '17:00'), gunler).tr, /^Bu gece Regaib/);
    assert.match(diniSerit([REGAIB], an('2026-12-11', '05:59'), gunler).tr, /^Bu gece Regaib/);
    assert.equal(diniSerit([REGAIB], an('2026-12-11', '06:00'), gunler), null);
    assert.equal(diniSerit([REGAIB], an('2026-12-09', '12:00'), gunler).tr, 'Yarın akşam Regaib Kandili');
  }
});

test('bozuk vakit metni yedeğe düşer (hesaplanmaz)', () => {
  const bozuk = [{ ...vakit('2026-12-10', 'xx', '??') }];
  assert.equal(diniSerit([REGAIB], an('2026-12-10', '16:50'), bozuk).tr, 'Bu akşam Regaib Kandili');
});

test('dinî gün: önceki gün «Yarın:», günü «Bugün:», sonrası yok', () => {
  assert.deepEqual(diniSerit([UC_AY], an('2026-12-09', '12:00'), GUNLER), { tr: 'Yarın: Üç Ayların Başlangıcı', fr: `Demain${NB}: Début des trois mois bénis` });
  assert.deepEqual(diniSerit([UC_AY], an('2026-12-10', '23:59'), GUNLER), { tr: 'Bugün: Üç Ayların Başlangıcı', fr: `Aujourd’hui${NB}: Début des trois mois bénis` });
  assert.equal(diniSerit([UC_AY], an('2026-12-11', '00:00'), GUNLER), null);
});

test('bayram: önceki gün «Yarın:», ilk, orta ve son gün tebrik, ertesi gün yok', () => {
  const yarin = { tr: 'Yarın: Ramazan Bayramı', fr: `Demain${NB}: Aïd al-Fitr` };
  assert.deepEqual(diniSerit([BAYRAM], an('2027-03-08', '10:00'), null), yarin);
  for (const g of ['2027-03-09', '2027-03-10', '2027-03-11']) {
    assert.deepEqual(diniSerit([BAYRAM], an(g, '00:05'), null), { tr: 'Ramazan Bayramı — Bayramınız mübarek olsun', fr: 'Aïd al-Fitr — Aïd moubarak' });
    assert.equal(diniSerit([BAYRAM], an(g, '23:59'), null).tr, 'Ramazan Bayramı — Bayramınız mübarek olsun');
  }
  assert.equal(diniSerit([BAYRAM], an('2027-03-12', '00:05'), null), null);
  assert.equal(diniSerit([BAYRAM], an('2027-03-07', '12:00'), null), null);
});

test('tek günlük bayram kaydı (bitiş yok) tarihinde tebrik gösterir', () => {
  const b = { tarih: '2027-05-16', tur: 'bayram', ad: { tr: 'Kurban Bayramı', fr: 'Aïd al-Adha' } };
  assert.equal(diniSerit([b], an('2027-05-16', '12:00'), null).tr, 'Kurban Bayramı — Bayramınız mübarek olsun');
  assert.equal(diniSerit([b], an('2027-05-17', '12:00'), null), null);
});

test('gerçek liste: 9, 10 ve 11 Aralık 2026 birleşik şerit (liste sırasıyla, « · » ile)', () => {
  const g9 = diniSerit(AKIS, an('2026-12-09', '12:00'), GUNLER);
  assert.deepEqual(g9, { tr: 'Yarın: Üç Ayların Başlangıcı · Yarın akşam Regaib Kandili', fr: `Demain${NB}: Début des trois mois bénis · Demain soir${NB}: Nuit de Raghaïb` });
  const g10 = diniSerit(AKIS, an('2026-12-10', '12:00'), GUNLER);
  assert.deepEqual(g10, { tr: 'Bugün: Üç Ayların Başlangıcı · Bu akşam Regaib Kandili', fr: `Aujourd’hui${NB}: Début des trois mois bénis · Ce soir${NB}: Nuit de Raghaïb` });
  const g10b = diniSerit(AKIS, an('2026-12-10', '20:00'), GUNLER);
  assert.deepEqual(g10b, { tr: 'Bugün: Üç Ayların Başlangıcı · Bu gece Regaib Kandili — Kandiliniz mübarek olsun', fr: `Aujourd’hui${NB}: Début des trois mois bénis · Cette nuit${NB}: Nuit de Raghaïb — Nuit bénie` });
  const g11 = diniSerit(AKIS, an('2026-12-11', '00:30'), GUNLER);
  assert.deepEqual(g11, { tr: 'Bu gece Regaib Kandili — Kandiliniz mübarek olsun', fr: `Cette nuit${NB}: Nuit de Raghaïb — Nuit bénie` });
  assert.equal(diniSerit(AKIS, an('2026-12-11', '08:00'), GUNLER), null);
});

test('Fransızca: «:» öncesi hep bölünmez boşluk (U+00A0), düz boşluk ya da ince boşluk yok', () => {
  for (const [t, hm] of [['2026-12-09', '12:00'], ['2026-12-10', '12:00'], ['2026-12-10', '20:00']]) {
    const m = diniSerit(AKIS, an(t, hm), GUNLER);
    assert.doesNotMatch(m.fr, /[^ ]:/);
    assert.doesNotMatch(m.fr, / :|\u202F:/);
    assert.match(m.fr, / :/);
  }
});

test('akışa: dünden 60 gün ilerisine; geçmiş ve uzak kayıtlar girmez, bitişi bugünü kapsayan bayram girer', () => {
  const a = diniGunleriAkisa(DINI_GUNLER, '2026-12-06');
  assert.deepEqual(a.map((x) => x.ad.tr), ['Üç Ayların Başlangıcı', 'Regaib Kandili', 'Miraç Kandili', 'Berat Kandili']);
  assert.ok(a.every((x) => Object.keys(x.ad).join() === 'tr,fr'));
  assert.ok(!a.some((x) => x.tarih < '2026-12-05'));
  // dün biten kayıt hâlâ girer (gece yarısından sonraki «Bu gece» için)
  assert.ok(diniGunleriAkisa(DINI_GUNLER, '2026-12-11').some((x) => x.ad.tr === 'Regaib Kandili'));
  assert.ok(!diniGunleriAkisa(DINI_GUNLER, '2026-12-12').some((x) => x.ad.tr === 'Regaib Kandili'));
  // çok günlü bayram: son gün de yarın kalmadan önce akışta
  assert.ok(diniGunleriAkisa(DINI_GUNLER, '2027-03-12').some((x) => x.bitis === '2027-03-11'));
  assert.ok(!diniGunleriAkisa(DINI_GUNLER, '2027-03-13').some((x) => x.bitis === '2027-03-11'));
  // ileri sınır
  assert.ok(diniGunleriAkisa(DINI_GUNLER, '2026-12-06', 60).every((x) => x.tarih <= '2027-02-04'));
});

test('eski akış (alan yok) ve bozuk veri: şerit yok, hata yok', () => {
  for (const kotu of [undefined, null, 'x', 7, {}, [], [null], [{}], [{ tarih: '2026-12-10', tur: 'kandil' }], [{ tarih: 'bozuk', tur: 'gun', ad: { tr: 'a', fr: 'b' } }], [{ tarih: '2026-12-10', tur: 'baska', ad: { tr: 'a', fr: 'b' } }]]) {
    assert.equal(diniSerit(kotu, an('2026-12-10', '12:00'), GUNLER), null);
  }
  // bozuk öğe öbürlerini engellemez
  assert.equal(diniSerit([null, REGAIB], an('2026-12-10', '12:00'), GUNLER).tr, 'Bu akşam Regaib Kandili');
});

test('yaz saati: Brüksel duvar saatine göre (cihaz saat dilimine bağlı değil)', () => {
  const yaz = { tarih: '2027-08-13', tur: 'kandil', ad: { tr: 'Mevlid Kandili', fr: 'Mawlid' } };
  const g = [vakit('2027-08-13', '05:00', '21:20')];
  assert.equal(diniSerit([yaz], an('2027-08-13', '21:19'), g).tr, 'Bu akşam Mevlid Kandili');
  assert.match(diniSerit([yaz], an('2027-08-13', '21:20'), g).tr, /^Bu gece/);
});
