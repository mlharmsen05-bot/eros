// Eros — weergave van het document: voorblad, inhoudsopgave, nummering, tabellen en grafieken.
// Puur tekenen; ophalen en ontsleutelen gebeurt in document.js.

const KLEUREN = { 1: '#338ced', 2: '#e76624', 3: '#00a888', ok: '#a9d8b6', warn: '#e9c48c', bad: '#ee9c90', grijs: 'rgba(236,232,223,.28)' };

const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined && txt !== null) e.textContent = txt; return e; };
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// Inline opmaak: **vet**, *schuin*, `code`. Alles eerst ge-escaped.
const inline = (s) => esc(s)
  .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
  .replace(/(^|[^*])\*(?!\s)(.+?)\*(?!\*)/g, '$1<i>$2</i>')
  .replace(/`(.+?)`/g, '<code>$1</code>');

/* ---------- Getallen uit tekst (voor sorteren, groeperen en grafieken) ---------- */
const getal = (s) => {
  if (s === null || s === undefined) return null;
  const t = String(s).replace(/\*\*/g, '').trim();
  const m = t.match(/[−-]?\s?[€$]?\s?~?\s?[−-]?\d[\d.]*(,\d+)?/);
  if (!m) return null;
  let r = m[0].replace(/[€$~\s]/g, '').replace('−', '-');
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(r) || r.includes(',')) r = r.replace(/\./g, '').replace(',', '.');
  const n = Number(r);
  return Number.isFinite(n) ? n : null;
};
const fmt = (n, d = 0) => Number(n).toLocaleString('nl-NL', { maximumFractionDigits: d });

/* Tooltip */
function nummer(blokken) {
  const teller = [0, 0, 0];
  blokken.forEach((b) => {
    if (b.t !== 'h' || b.niveau > 3) return;
    const i = b.niveau - 1;
    teller[i] += 1; for (let j = i + 1; j < 3; j += 1) teller[j] = 0;
    b.nr = teller.slice(0, b.niveau).join('.');
    b.id = `h-${b.nr.replace(/\./g, '-')}`;
  });
}

function voorblad(doc) {
  const s = el('section', 'doc-voorblad');
  const merk = el('div', 'brand doc-merk');
  merk.append(document.getElementById('logo').content.cloneNode(true), el('span', 'brand-word', 'eros'));
  const midden = el('div', 'doc-voorblad-midden');
  midden.append(el('div', 'eyebrow', doc.meta.soort || 'document'), el('h1', 'doc-titel', doc.meta.titel), el('p', 'doc-ondertitel', doc.meta.ondertitel || ''));
  s.append(merk, midden);
  if (doc.meta.kerncijfers && doc.meta.kerncijfers.length) s.append(kpiBlok(doc.meta.kerncijfers));
  const voet = el('div', 'doc-voorblad-voet');
  voet.append(el('span', '', `versie ${doc.meta.versie}`), el('span', '', doc.meta.datum), el('span', '', 'vertrouwelijk'));
  s.append(voet);
  return s;
}

function inhoudsopgave(blokken) {
  const nav = el('nav', 'doc-toc'); nav.setAttribute('aria-label', 'Inhoudsopgave');
  nav.append(el('h2', 'doc-toc-kop', 'inhoud'));
  const ol = el('ol');
  blokken.filter((b) => b.t === 'h' && b.niveau <= 2).forEach((b) => {
    const li = el('li', `doc-toc-n${b.niveau}`);
    const a = el('a'); a.href = `#${b.id}`;
    a.onclick = (e) => { e.preventDefault(); document.getElementById(b.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    a.append(el('span', 'doc-toc-nr', b.nr), el('span', '', b.tekst));
    li.append(a); ol.append(li);
  });
  nav.append(ol);
  return nav;
}

function kpiBlok(items) {
  const g = el('div', 'doc-kpis');
  items.forEach((k) => {
    const t = el('div', 'doc-kpi');
    t.append(el('div', 'doc-kpi-label', k.label), el('div', 'doc-kpi-waarde', k.waarde));
    if (k.toelichting) t.append(el('div', 'doc-kpi-sub', k.toelichting));
    g.append(t);
  });
  return g;
}

/* Tooltip, gedeeld door alle grafieken */
let tip = null;
const toonTip = (e, html) => {
  if (!tip) { tip = el('div', 'doc-tip'); document.body.append(tip); }
  tip.innerHTML = html; tip.hidden = false;
  const x = Math.min(e.clientX + 14, window.innerWidth - tip.offsetWidth - 8);
  tip.style.left = `${x}px`; tip.style.top = `${e.clientY + 14}px`;
};
const verbergTip = () => { if (tip) tip.hidden = true; };

// Horizontale staven. spec: { titel, eenheid, labels[], reeksen:[{naam, waarden[], kleur}], gestapeld, decimalen }
function grafiek(spec) {
  const wrap = el('figure', 'doc-grafiek');
  if (spec.titel) wrap.append(el('figcaption', 'doc-grafiek-titel', spec.titel));
  if (spec.ondertitel) wrap.append(el('div', 'doc-grafiek-sub', spec.ondertitel));
  const reeksen = spec.reeksen || [];
  const kleur = (r, i) => KLEUREN[r.kleur] || r.kleur || KLEUREN[i + 1] || KLEUREN.grijs;
  const d = spec.decimalen || 0;
  const eenheid = spec.eenheid ? ` ${spec.eenheid}` : '';
  const voor = spec.voorvoegsel || '';
  if (reeksen.length > 1 || spec.gestapeld) {
    const leg = el('div', 'doc-legenda');
    reeksen.forEach((r, i) => { const s = el('span'); const dot = el('i'); dot.style.background = kleur(r, i); s.append(dot, r.naam); leg.append(s); });
    wrap.append(leg);
  }
  const rijen = el('div', 'doc-staven');
  if (spec.gestapeld) {
    spec.labels.forEach((lab, li) => {
      const totaal = reeksen.reduce((s, r) => s + (r.waarden[li] || 0), 0) || 1;
      const rij = el('div', 'doc-staaf-rij doc-gestapeld');
      rij.append(el('div', 'doc-staaf-label', lab));
      const baan = el('div', 'doc-staaf-baan doc-stapel');
      reeksen.forEach((r, i) => {
        const v = r.waarden[li] || 0; if (!v) return;
        const seg = el('span', 'doc-seg'); seg.style.width = `${(v / totaal) * 100}%`; seg.style.background = kleur(r, i);
        seg.onmousemove = (e) => toonTip(e, `<b>${esc(r.naam)}</b><br>${voor}${fmt(v, d)}${esc(eenheid)} (${fmt((v / totaal) * 100)}%)`);
        seg.onmouseleave = verbergTip;
        baan.append(seg);
      });
      rij.append(baan, el('div', 'doc-staaf-waarde', `${voor}${fmt(totaal, d)}${eenheid}`));
      rijen.append(rij);
    });
  } else {
    const alle = reeksen.flatMap((r) => r.waarden.map((v) => Math.abs(v || 0)));
    const max = Math.max(...alle, 1);
    spec.labels.forEach((lab, li) => {
      const groep = el('div', 'doc-staaf-groep');
      groep.append(el('div', 'doc-staaf-label', lab));
      const banen = el('div', 'doc-staaf-banen');
      reeksen.forEach((r, i) => {
        const v = r.waarden[li];
        const rij = el('div', 'doc-staaf-rij');
        const baan = el('div', 'doc-staaf-baan');
        const s = el('span', 'doc-staaf'); s.style.width = `${Math.max(0.6, (Math.abs(v || 0) / max) * 100)}%`; s.style.background = kleur(r, i);
        s.onmousemove = (e) => toonTip(e, `<b>${esc(lab)}</b>${reeksen.length > 1 ? `<br>${esc(r.naam)}` : ''}<br>${voor}${fmt(v, d)}${esc(eenheid)}`);
        s.onmouseleave = verbergTip;
        baan.append(s);
        rij.append(baan, el('div', 'doc-staaf-waarde', `${v < 0 ? '−' : ''}${voor}${fmt(Math.abs(v), d)}${eenheid}`));
        banen.append(rij);
      });
      groep.append(banen);
      rijen.append(groep);
    });
  }
  wrap.append(rijen);
  if (spec.bron) wrap.append(el('div', 'doc-grafiek-bron', spec.bron));
  // Tabelweergave van dezelfde data
  const det = el('details', 'doc-data');
  det.append(el('summary', '', 'bekijk als tabel'));
  const t = el('table'); const th = el('tr'); th.append(el('th', '', ''));
  reeksen.forEach((r) => th.append(el('th', 'num', r.naam || spec.eenheid || 'waarde')));
  t.append(el('thead')); t.tHead.append(th);
  const tb = el('tbody');
  spec.labels.forEach((lab, li) => { const tr = el('tr'); tr.append(el('td', '', lab)); reeksen.forEach((r) => tr.append(el('td', 'num', `${voor}${fmt(r.waarden[li], d)}`))); tb.append(tr); });
  t.append(tb); det.append(t);
  wrap.append(det);
  return wrap;
}

// Tabel met sorteren, en bij genoeg rijen: groeperen (draaitabel) en grafiek.
function tabel(b) {
  const wrap = el('div', 'doc-tabel');
  const kop = b.kop; const rijen = b.rijen;
  const numeriek = kop.map((_, ci) => rijen.filter((r) => r[ci] && r[ci] !== '–').length > 0 && rijen.every((r) => !r[ci] || r[ci] === '–' || getal(r[ci]) !== null) && ci > 0);
  const tekstkol = kop.map((_, ci) => !numeriek[ci] && new Set(rijen.map((r) => r[ci])).size < rijen.length && new Set(rijen.map((r) => r[ci])).size > 1);
  let sorteer = { kol: -1, op: 1 };
  let groep = -1;
  let alsGrafiek = false;
  const balk = el('div', 'doc-tabel-balk');
  const inhoud = el('div');

  const tekenTabel = () => {
    inhoud.replaceChildren();
    if (alsGrafiek) {
      const ci = numeriek.findIndex(Boolean);
      inhoud.append(grafiek({ labels: rijen.map((r) => r[0].replace(/\*\*/g, '')), reeksen: numeriek.map((n, i) => (n ? { naam: kop[i], waarden: rijen.map((r) => getal(r[i]) || 0) } : null)).filter(Boolean).slice(0, 3), titel: kop[ci] }));
      return;
    }
    const tw = el('div', 'tablewrap'); const t = el('table');
    const thead = el('thead'); const tr = el('tr');
    let toonKop = kop; let toonRijen = rijen.map((r) => [...r]);
    if (groep >= 0) {
      const map = new Map();
      rijen.forEach((r) => { const k = r[groep] || '—'; if (!map.has(k)) map.set(k, []); map.get(k).push(r); });
      toonKop = [kop[groep], 'aantal', ...kop.filter((_, i) => numeriek[i] && i !== groep).map((k) => `som ${k}`)];
      toonRijen = [...map.entries()].map(([k, rs]) => [k, String(rs.length), ...kop.map((_, i) => i).filter((i) => numeriek[i] && i !== groep).map((i) => fmt(rs.reduce((s, r) => s + (getal(r[i]) || 0), 0), 2))]);
    }
    toonKop.forEach((k, ci) => {
      const h = el('th', groep < 0 && numeriek[ci] ? 'num' : ''); h.innerHTML = inline(k);
      if (groep < 0) {
        h.classList.add('doc-sorteer'); h.tabIndex = 0;
        if (sorteer.kol === ci) h.append(el('span', 'doc-pijl', sorteer.op > 0 ? ' ↑' : ' ↓'));
        h.onclick = () => { sorteer = { kol: ci, op: sorteer.kol === ci ? -sorteer.op : 1 }; tekenTabel(); };
      }
      tr.append(h);
    });
    thead.append(tr); t.append(thead);
    if (sorteer.kol >= 0 && groep < 0) {
      const c = sorteer.kol;
      toonRijen.sort((a, z) => {
        const x = getal(a[c]); const y = getal(z[c]);
        if (numeriek[c] && x !== null && y !== null) return (x - y) * sorteer.op;
        return String(a[c]).localeCompare(String(z[c]), 'nl') * sorteer.op;
      });
    }
    const tb = el('tbody');
    toonRijen.forEach((r) => {
      const rr = el('tr');
      r.forEach((c, ci) => { const td = el('td', (groep < 0 ? numeriek[ci] : ci > 0) ? 'num' : ''); td.innerHTML = inline(c || ''); rr.append(td); });
      tb.append(rr);
    });
    t.append(tb); tw.append(t); inhoud.append(tw);
  };

  if (rijen.length >= 5 && tekstkol.some(Boolean)) {
    const s = el('select', 'dash-select'); s.setAttribute('aria-label', 'Groeperen op');
    s.append(new Option('geen groepering', '-1'));
    kop.forEach((k, i) => { if (tekstkol[i]) s.append(new Option(`groeperen op ${k.replace(/\*\*/g, '').toLowerCase()}`, String(i))); });
    s.onchange = () => { groep = Number(s.value); alsGrafiek = false; tekenTabel(); };
    balk.append(s);
  }
  if (rijen.length >= 3 && numeriek.some(Boolean)) {
    const k = el('button', 'ghost', 'als grafiek'); k.type = 'button';
    k.onclick = () => { alsGrafiek = !alsGrafiek; k.textContent = alsGrafiek ? 'als tabel' : 'als grafiek'; tekenTabel(); };
    balk.append(k);
  }
  if (balk.childElementCount) wrap.append(balk);
  wrap.append(inhoud);
  tekenTabel();
  return wrap;
}

function blokNaarEl(b) {
  switch (b.t) {
    case 'h': {
      const h = el(`h${Math.min(b.niveau + 1, 4)}`, `doc-h doc-h${b.niveau}`); h.id = b.id || '';
      if (b.nr) h.append(el('span', 'doc-nr', b.nr));
      const s = el('span'); s.innerHTML = inline(b.tekst); h.append(s);
      return h;
    }
    case 'p': { const p = el('p', 'doc-p'); p.innerHTML = inline(b.tekst); return p; }
    case 'noot': { const p = el('div', 'doc-noot'); p.innerHTML = inline(b.tekst); return p; }
    case 'ul': case 'ol': {
      const l = el(b.t, 'doc-lijst');
      b.items.forEach((it) => {
        const li = el('li'); li.innerHTML = inline(it.tekst);
        if (it.sub && it.sub.length) { const u = el('ul', 'doc-lijst'); it.sub.forEach((s) => { const x = el('li'); x.innerHTML = inline(s); u.append(x); }); li.append(u); }
        l.append(li);
      });
      return l;
    }
    case 'tabel': return tabel(b);
    case 'grafiek': return grafiek(b.spec);
    case 'kpi': return kpiBlok(b.items);
    case 'lijn': return el('hr', 'doc-lijn');
    default: return el('div');
  }
}

function render(doc, wortel, extra) {
  const blokken = doc.blokken;
  nummer(blokken);
  wortel.replaceChildren();
  const balk = el('div', 'doc-actiebalk');
  if (extra && extra.melding) balk.append(extra.melding);
  const print = el('button', 'ghost', 'pdf / afdrukken'); print.type = 'button'; print.onclick = () => window.print();
  balk.append(print);
  wortel.append(balk);
  const blad = el('article', 'doc');
  blad.append(voorblad(doc), inhoudsopgave(blokken));
  if (doc.meta.wijzigingen && doc.meta.wijzigingen.length) {
    const w = el('aside', 'doc-wijzigingen');
    w.append(el('div', 'doc-grafiek-titel', `nieuw in versie ${doc.meta.versie}`));
    const ul = el('ul', 'doc-lijst'); doc.meta.wijzigingen.forEach((x) => { const li = el('li'); li.innerHTML = inline(x); ul.append(li); });
    w.append(ul); blad.append(w);
  }
  const lijf = el('div', 'doc-lijf');
  blokken.forEach((b) => lijf.append(blokNaarEl(b)));
  blad.append(lijf);
  wortel.append(blad);
}


export { render, el };
