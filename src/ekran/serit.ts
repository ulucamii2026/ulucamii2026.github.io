/** Dinî gün şeridi çizimi (src/lib/ekran/diniSerit.ts metni üretir). Metin textContent ile yazılır; yıldız sabit SVG'dir. */
import type { SeritMetni } from '../lib/ekran/diniSerit.ts';
import { el } from './gorunum.ts';
import { YILDIZ_SVG } from './susleme.ts';

/** Şeridi yazar ya da gizler; görünürlük değiştiyse true (slayt alanı yeniden ölçülmeli). `ekran`a `data-serit` yazılır:
 *  şerit açıkken üst bandın kırmızı çizgisi şeridin altına taşınır (ekran.css). İskelette şerit kutusu yoksa (eski
 *  önbellekli sayfa) hiçbir şey yapılmaz. */
export function seritCiz(kok: HTMLElement | null, ekran: HTMLElement, m: SeritMetni | null): boolean {
  if (!kok) return false;
  let metin = kok.querySelector('.din-metin') as HTMLElement | null;
  if (m && !metin) {
    const yildiz = el('span', 'din-yildiz-kutu');
    yildiz.innerHTML = YILDIZ_SVG;
    kok.appendChild(yildiz);
    metin = el('div', 'din-metin');
    metin.appendChild(el('b', 'din-tr'));
    const fr = el('span', 'din-fr fr');
    fr.setAttribute('lang', 'fr');
    metin.appendChild(fr);
    kok.appendChild(metin);
  }
  if (metin && m) {
    const tr = metin.querySelector('.din-tr') as HTMLElement;
    const fr = metin.querySelector('.din-fr') as HTMLElement;
    if (tr.textContent !== m.tr) tr.textContent = m.tr;
    if (fr.textContent !== m.fr) fr.textContent = m.fr;
  }
  const gizli = !m;
  const degisti = kok.hidden !== gizli;
  kok.hidden = gizli;
  if (gizli) ekran.removeAttribute('data-serit');
  else ekran.setAttribute('data-serit', 'var');
  return degisti;
}
