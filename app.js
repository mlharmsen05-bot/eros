/* Eros dashboard — logica (overgezet uit het Claude-dashboard) */
window.kp = window.kp || {};
const MAANDEN = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
kp.fmtDate = (s) => (!s || typeof s !== 'string' || s.length < 10) ? '—' : `${Number(s.slice(8, 10))} ${MAANDEN.at(Number(s.slice(5, 7)) - 1)} ${s.slice(0, 4)}`;
kp.fmtNum = (n) => (n === null || n === undefined || n === '') ? '—' : Number(n).toLocaleString('nl-NL');
kp.vandaag = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
kp.enc = (s) => String(s).replace(/%/g, '%25').replace(/&/g, '%26').replace(/=/g, '%3D');
kp.clean = (row) => { const o = {}; Object.keys(row).forEach((k) => { if (k !== 'id') o[k] = row[k]; }); return o; };
kp.save = async (fn) => {
  let ok = true;
  try { const db = await claude.use('db'); await fn(db); } catch (e) { console.error(e); ok = false; }
  document.querySelectorAll('#unsaved').forEach((p) => { p.hidden = ok; });
  return ok;
};
kp.ready = (el, ...ids) => {
  const st = ids.map((id) => dash.data(id).status);
  if (st.includes('loading')) { el.classList.add('dash-skeleton'); return false; }
  el.classList.remove('dash-skeleton');
  return st.every((s) => s === 'ok');
};
kp.rows = (id) => { const d = dash.data(id); return d.status === 'ok' && Array.isArray(d.data) ? d.data : []; };
kp.mine = (id) => kp.rows(id);
kp.el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined && txt !== null) e.textContent = txt; return e; };
kp.mark = (e) => e;
kp.statusCls = (s) => ({ Actief: 's-ok', Klaar: 's-ok', Gehaald: 's-ok', Beheerst: 's-ok', Bezig: 's-warn', Opstart: 's-warn', 'In behandeling': 's-warn', Gepauzeerd: 's-warn', Geblokkeerd: 's-bad', 'Niet gehaald': 's-bad' })[s] || '';
kp.pill = (txt) => kp.el('span', `pill ${kp.statusCls(txt)}`, txt || '—');
kp.select = (opts, val, label, onchange) => {
  const s = kp.el('select', 'dash-select'); s.setAttribute('aria-label', label);
  opts.forEach((o) => s.append(new Option(o))); s.value = val; s.onchange = () => onchange(s.value); return s;
};
kp.projNaam = (id) => (kp.rows('projecten').find((p) => p.id === id) || {}).naam || '—';
kp.projSort = (a, b) => (Number(String(a.project || 'p9').slice(1)) - Number(String(b.project || 'p9').slice(1))) || ((a.nr || 0) - (b.nr || 0));
const vandaagStr = () => kp.vandaag();

/* ---------- Navigatie ---------- */
kp.s = { tab: 'dashboard', f: { ws: '', status: '', poort: '', project: '' } };
kp.TABS = ['dashboard', 'taken', 'poorten', 'kpis', 'risicos', 'besluiten', 'document'];
kp.go = (patch) => {
  if (patch.tab && patch.tab !== 'taken' && !patch.f) kp.s.f = { ws: '', status: '', poort: '', project: '' };
  if (patch.tab && patch.f && !('project' in patch.f)) patch.f.project = '';
  if (patch.tab) kp.s.tab = kp.TABS.includes(patch.tab) ? patch.tab : 'dashboard';
  if (patch.f) kp.s.f = { ...kp.s.f, ...patch.f };
  document.querySelectorAll('.tabpane').forEach((e) => { e.hidden = e.id !== `tab-${kp.s.tab}`; });
  document.querySelectorAll('#tabs button').forEach((b) => { const on = b.dataset.tab === kp.s.tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
  dash.setLink(kp.s.tab === 'dashboard' ? 'overzicht' : kp.s.tab);
  if (kp.s.tab === 'document' && window.erosDocument) window.erosDocument.open();
  ['filter-project', 'filter-ws', 'filter-poort', 'filter-status', 'filter-chip', 'taken-rijen', 'pk-taak', 'pk-poort', 'pk-kpi', 'pk-risico', 'pk-besluit'].forEach((n) => dash.draw(n));
  if (patch.tab && kp.gestart) {
    const s = document.getElementById('project');
    if (s && s.getBoundingClientRect().top < 0) s.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
  kp.gestart = true;
};
document.querySelectorAll('#tabs button').forEach((b) => b.addEventListener('click', () => kp.go({ tab: b.dataset.tab })));
document.getElementById('f-wis').addEventListener('click', () => kp.go({ f: { ws: '', status: '', poort: '', project: '' } }));

/* ---------- Berekeningen ---------- */
dash.calc('samenvatting', {
  inputs: ['taken', 'poorten', 'risicos'],
  fn: (taken, poorten, risicos) => {
    const vandaag = vandaagStr();
    const klaar = taken.filter((x) => x.status === 'Klaar').length;
    const bezig = taken.filter((x) => x.status === 'Bezig').length;
    const open = poorten.filter((g) => g.status !== 'Gehaald').sort((a, b) => String(a.deadline).localeCompare(String(b.deadline)));
    const v = open[0];
    return [{
      totaal: taken.length,
      klaar,
      pct: taken.length ? Math.round(klaar / taken.length * 100) : 0,
      bezig,
      pctBezig: taken.length ? Math.round(bezig / taken.length * 100) : 0,
      telaat: taken.filter((x) => x.status !== 'Klaar' && x.deadline && x.deadline < vandaag).length,
      geblokkeerd: taken.filter((x) => x.status === 'Geblokkeerd').length,
      risicoHoog: risicos.filter((r) => r.status !== 'Beheerst' && r.impact === 'Hoog').length,
      poortenGehaald: poorten.filter((g) => g.status === 'Gehaald').length,
      poortenTotaal: poorten.length,
      volgende: v ? v.naam : null,
      volgendeId: v ? v.id : null,
      volgendeDatum: v ? v.deadline : null,
      dagen: v && v.deadline ? Math.round((Date.parse(v.deadline) - Date.parse(vandaag)) / 864e5) : null
    }];
  }
});

dash.calc('poortvoortgang', {
  inputs: ['poorten', 'taken'],
  fn: (poorten, taken) => poorten.map((p) => ({
    id: p.id,
    klaar: taken.filter((t) => t.poort === p.id && t.status === 'Klaar').length,
    totaal: taken.filter((t) => t.poort === p.id).length
  }))
});

dash.calc('werkstroomvoortgang', {
  inputs: ['taken'],
  fn: (taken) => {
    const m = new Map();
    taken.forEach((t) => {
      const werkstroom = t.werkstroom || 'Overig';
      const project = t.project || '';
      const k = `${project}|${werkstroom}`;
      const r = m.get(k) || { project, werkstroom, klaar: 0, totaal: 0 };
      r.totaal += 1; if (t.status === 'Klaar') r.klaar += 1; m.set(k, r);
    });
    return [...m.values()].map((r) => ({ ...r, pct: Math.round(r.klaar / r.totaal * 100) }))
      .sort((a, b) => a.project.localeCompare(b.project, 'nl', { numeric: true }) || a.werkstroom.localeCompare(b.werkstroom, 'nl'));
  }
});

dash.calc('projectvoortgang', {
  inputs: ['projecten', 'taken', 'poorten'],
  fn: (projecten, taken, poorten) => {
    const vandaag = vandaagStr();
    return projecten.map((p) => {
      const t = taken.filter((x) => x.project === p.id);
      const g = poorten.filter((x) => x.project === p.id);
      const klaar = t.filter((x) => x.status === 'Klaar').length;
      const bezig = t.filter((x) => x.status === 'Bezig').length;
      const v = g.filter((x) => x.status !== 'Gehaald').sort((a, b) => String(a.deadline).localeCompare(String(b.deadline)))[0];
      return {
        id: p.id, totaal: t.length, klaar, bezig,
        pct: t.length ? Math.round(klaar / t.length * 100) : 0,
        pctBezig: t.length ? Math.round(bezig / t.length * 100) : 0,
        telaat: t.filter((x) => x.status !== 'Klaar' && x.deadline && x.deadline < vandaag).length,
        poortenGehaald: g.filter((x) => x.status === 'Gehaald').length,
        poortenTotaal: g.length,
        volgende: v ? v.naam : null,
        volgendeDatum: v ? v.deadline : null
      };
    });
  }
});

/* ---------- Overzicht ---------- */
dash.draw('projectregel', (el) => {
  const p = kp.rows('projecten').sort((a, b) => (a.nr || 0) - (b.nr || 0)).filter((x) => x.naam !== 'Eros als bedrijf');
  el.textContent = p.map((x) => x.naam.toLowerCase()).join(' · ');
});

dash.draw('voortgang', (el) => {
  el.replaceChildren();
  if (!kp.ready(el, 'samenvatting')) return;
  const s = (dash.data('samenvatting').data || []).at(0);
  if (!s) return;
  const n = (v) => kp.el('span', '', kp.fmtNum(v));
  const head = kp.el('div', 'spread');
  const left = kp.el('div'); left.append(kp.el('div', 'muted', 'ero'));
  const big = kp.el('div', 'big'); big.append(n(s.pct), '%'); left.append(big);
  const right = kp.el('div', 'muted'); right.style.textAlign = 'right';
  right.append(n(s.klaar), ' van ', n(s.totaal), ' taken klaar', kp.el('br'), n(s.poortenGehaald), ' van ', n(s.poortenTotaal), ' poorten gehaald');
  head.append(left, right);
  const bar = kp.el('div', 'bar'); bar.style.display = 'flex';
  bar.setAttribute('role', 'img'); bar.setAttribute('aria-label', `ero ${s.pct}%: ${s.pct}% van de taken klaar, ${s.pctBezig}% bezig`);
  const klaar = kp.el('span'); klaar.style.width = `${s.pct}%`; klaar.style.background = 'var(--color-ok)';
  const bezig = kp.el('span'); bezig.style.width = `${s.pctBezig}%`; bezig.style.background = 'var(--color-warn)';
  bar.append(klaar, bezig);
  const legend = kp.el('div', 'row muted');
  const dot = (color, label) => { const d = kp.el('span'); d.style.cssText = `display:inline-block;width:10px;height:10px;border-radius:50%;background:${color};margin-right:6px`; const w = kp.el('span'); w.append(d, label); return w; };
  legend.append(dot('var(--color-ok)', `Klaar ${s.pct}%`), dot('var(--color-warn)', `Bezig ${s.pctBezig}%`), dot('rgba(236,232,223,.2)', `Nog te doen ${Math.max(0, 100 - s.pct - s.pctBezig)}%`));
  el.append(head, bar, legend);
});

dash.draw('p-zin', (el) => {
  el.replaceChildren();
  if (!kp.ready(el, 'samenvatting')) { el.textContent = '—'; return; }
  const s = (dash.data('samenvatting').data || []).at(0);
  if (!s) { el.textContent = 'Nog geen gegevens.'; return; }
  const n = (v) => kp.el('b', '', kp.fmtNum(v));
  const link = (kids, patch) => { const b = kp.el('button', 'linkbtn'); b.type = 'button'; b.append(...kids); b.onclick = () => kp.go(patch); return b; };
  el.append(n(s.klaar), ' van ', n(s.totaal), ' taken klaar (', n(s.pct), '%), ');
  el.append(link([n(s.bezig), ' bezig'], { tab: 'taken', f: { status: 'Bezig', ws: '', poort: '' } }), '. ');
  if (s.volgende) el.append('Volgende poort: ', link([kp.el('b', '', s.volgende)], { tab: 'taken', f: { poort: s.volgendeId, ws: '', status: '' } }), ` op ${kp.fmtDate(s.volgendeDatum)}, nog `, n(s.dagen), ' dagen. ');
  if (s.telaat > 0) el.append(link([n(s.telaat), ' taken over hun deadline'], { tab: 'taken', f: { status: 'telaat', ws: '', poort: '' } }), '. ');
  else el.append('Geen taken over hun deadline. ');
  if (s.risicoHoog > 0) el.append(link([n(s.risicoHoog), ' open risico’s met hoge impact'], { tab: 'risicos' }), '.');
});

dash.draw('project-kaarten', (el) => {
  el.replaceChildren();
  if (!kp.ready(el, 'projecten', 'projectvoortgang')) return;
  const v = kp.rows('projectvoortgang');
  const rows = [...kp.rows('projecten')].sort((a, b) => (a.nr || 0) - (b.nr || 0));
  if (!rows.length) { el.append(kp.el('p', 'empty', 'Nog geen projecten.')); return; }
  rows.forEach((p) => {
    const s = v.find((x) => x.id === p.id) || { klaar: 0, totaal: 0, pct: 0, pctBezig: 0, telaat: 0, poortenGehaald: 0, poortenTotaal: 0 };
    const n = (val) => kp.el('span', '', kp.fmtNum(val));
    const card = kp.el('div', 'card click proj'); card.tabIndex = 0; card.setAttribute('role', 'button'); card.setAttribute('aria-label', `Taken van ${p.naam}`);
    const top = kp.el('div', 'spread');
    top.append(kp.el('span', 'projnr', String(p.nr || '').padStart(2, '0')), kp.pill(p.status));
    const mid = kp.el('div', 'spread projmid');
    const big = kp.el('div', 'big'); big.append(n(s.pct), '%');
    const cnt = kp.el('div', 'muted'); cnt.style.textAlign = 'right';
    cnt.append(n(s.klaar), ' van ', n(s.totaal), ' taken', kp.el('br'), n(s.poortenGehaald), ' van ', n(s.poortenTotaal), ' poorten');
    mid.append(big, cnt);
    const bar = kp.el('div', 'bar duo');
    const a = kp.el('span'); a.style.width = `${s.pct}%`; a.style.background = 'var(--color-ok)';
    const b = kp.el('span'); b.style.width = `${s.pctBezig}%`; b.style.background = 'var(--color-warn)';
    bar.append(a, b);
    const foot = kp.el('div', 'projfoot');
    foot.append(kp.el('span', '', s.volgende ? `volgende poort: ${s.volgende}, ${kp.fmtDate(s.volgendeDatum)}` : 'geen open poorten'));
    if (s.telaat > 0) { const l = kp.el('span', 'te-laat'); l.append(n(s.telaat), ' te laat'); foot.append(l); }
    card.append(top, kp.el('div', 'projnaam', p.naam), kp.el('div', 'projrol', p.rol || ''), mid, bar, foot);
    const go = () => kp.go({ tab: 'taken', f: { project: p.id, ws: '', status: '', poort: '' } });
    card.addEventListener('click', go); card.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    el.append(card);
  });
});

dash.draw('aandacht-lijst', (el) => {
  el.replaceChildren();
  if (!kp.ready(el, 'taken')) return;
  const vandaag = vandaagStr();
  const alle = kp.mine('taken');
  const rows = alle.filter((t) => t.status === 'Geblokkeerd' || (t.status !== 'Klaar' && t.deadline && t.deadline < vandaag))
    .sort((a, b) => String(a.deadline).localeCompare(String(b.deadline)));
  const binnenkort = alle.filter((t) => t.status !== 'Klaar' && t.deadline && t.deadline >= vandaag && (Date.parse(t.deadline) - Date.parse(vandaag)) / 864e5 <= 14)
    .sort((a, b) => String(a.deadline).localeCompare(String(b.deadline)));
  if (!rows.length && !binnenkort.length) { el.append(kp.el('p', 'empty', 'Niets dringends: geen taken te laat, geblokkeerd of binnen 14 dagen.')); return; }
  const item = (t, warn, label) => {
    const a = kp.el('div', warn ? 'alert warn' : 'alert'); a.tabIndex = 0; a.setAttribute('role', 'button');
    a.append(kp.el('span', '', t.taak), kp.el('span', 'muted', `${kp.projNaam(t.project)} · ${label}`));
    const go = () => kp.go({ tab: 'taken', f: { ws: t.werkstroom || '', status: '', poort: '', project: t.project || '' } });
    a.addEventListener('click', go); a.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    el.append(a);
  };
  rows.slice(0, 6).forEach((t) => item(t, false, t.status === 'Geblokkeerd' ? 'geblokkeerd' : `te laat, ${kp.fmtDate(t.deadline)}`));
  binnenkort.slice(0, 6).forEach((t) => item(t, true, `deadline ${kp.fmtDate(t.deadline)}`));
});

dash.draw('ws-balken', (el) => {
  el.replaceChildren();
  if (!kp.ready(el, 'werkstroomvoortgang')) return;
  const rows = kp.rows('werkstroomvoortgang');
  if (!rows.length) { el.append(kp.el('p', 'empty', 'Nog geen taken. Voeg ze toe op het tabblad Taken.')); return; }
  let vorig = null;
  rows.forEach((r) => {
    if (r.project !== vorig) { vorig = r.project; el.append(kp.el('div', 'groupkop', kp.projNaam(r.project))); }
    const row = kp.el('div', 'wsrow click'); row.tabIndex = 0; row.setAttribute('role', 'button'); row.setAttribute('aria-label', `Taken van ${r.werkstroom}`);
    const bar = kp.el('div', 'bar'); const fill = kp.el('span'); fill.style.width = `${r.pct}%`; fill.style.background = r.pct >= 100 ? 'var(--color-ok)' : 'var(--pf-acc)'; bar.append(fill);
    row.append(kp.el('span', '', r.werkstroom), bar, kp.el('span', 'num muted', `${r.klaar}/${r.totaal}`));
    const go = () => kp.go({ tab: 'taken', f: { ws: r.werkstroom, status: '', poort: '', project: r.project } });
    row.addEventListener('click', go); row.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    el.append(row);
  });
});

dash.draw('kpi-tegels', (el) => {
  el.replaceChildren();
  if (!kp.ready(el, 'kpis')) return;
  const rows = [...kp.mine('kpis')].sort(kp.projSort);
  if (!rows.length) { el.append(kp.el('p', 'empty', 'Nog geen KPI’s. Voeg ze toe op het tabblad KPI’s.')); return; }
  let vorig = null; let grid = null;
  rows.forEach((k) => {
    if (k.project !== vorig || !grid) { vorig = k.project; el.append(kp.el('div', 'groupkop', kp.projNaam(k.project))); grid = kp.el('div', 'grid'); el.append(grid); }
    const eur = k.eenheid === 'euro';
    const card = kp.el('div', 'card click'); card.tabIndex = 0; card.setAttribute('role', 'button');
    const big = kp.el('div', 'big', (eur ? '€' : '') + kp.fmtNum(k.huidig));
    const doel = kp.el('div', 'muted', `doel ${eur ? '€' : ''}${kp.fmtNum(k.doel)}${eur ? '' : ` ${k.eenheid || ''}`}`);
    const p = k.doel ? Math.max(0, Math.min(1, Number(k.huidig) / Number(k.doel))) : 0;
    const bar = kp.el('div', 'bar'); const fill = kp.el('span'); fill.style.width = `${p * 100}%`; fill.style.background = p >= 1 ? 'var(--color-ok)' : 'var(--pf-acc)'; bar.append(fill);
    card.append(kp.el('div', 'muted', k.kpi), big, doel, bar);
    const go = () => kp.go({ tab: 'kpis' });
    card.addEventListener('click', go); card.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    grid.append(card);
  });
});

dash.draw('poort-kaarten', (el) => {
  el.replaceChildren();
  if (!kp.ready(el, 'poorten', 'poortvoortgang')) return;
  const voortgang = kp.rows('poortvoortgang');
  const vandaag = vandaagStr();
  const rows = [...kp.mine('poorten')].sort((a, b) => String(a.deadline).localeCompare(String(b.deadline)) || (a.nr || 0) - (b.nr || 0));
  if (!rows.length) { el.append(kp.el('p', 'empty', 'Nog geen poorten. Voeg ze toe op het tabblad Poorten.')); return; }
  rows.forEach((g) => {
    const v = voortgang.find((x) => x.id === g.id) || { klaar: 0, totaal: 0 };
    const card = kp.el('div', 'card click'); card.tabIndex = 0; card.setAttribute('role', 'button'); card.setAttribute('aria-label', `Taken van poort ${g.naam}`);
    const head = kp.el('div', 'spread');
    const dl = kp.el('span', 'muted', kp.fmtDate(g.deadline));
    if (g.status !== 'Gehaald' && g.deadline && g.deadline < vandaag) dl.style.color = 'var(--color-bad)';
    head.append(kp.el('b', '', `${g.nr}. ${g.naam}`), dl);
    const bar = kp.el('div', 'bar'); const fill = kp.el('span'); fill.style.width = `${v.totaal ? v.klaar / v.totaal * 100 : 0}%`; fill.style.background = 'var(--pf-acc)'; bar.append(fill);
    const cnt = kp.el('div', 'spread');
    cnt.append(kp.el('span', 'muted', `${v.klaar}/${v.totaal} taken`), kp.pill(g.status));
    card.append(kp.el('div', 'projlabel', kp.projNaam(g.project)), head, kp.el('div', 'muted', g.criterium || ''), bar, cnt);
    const go = () => kp.go({ tab: 'taken', f: { poort: g.id, ws: '', status: '' } });
    card.addEventListener('click', go); card.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    el.append(card);
  });
});

dash.draw('risico-top', (el) => {
  el.replaceChildren();
  if (!kp.ready(el, 'risicos')) return;
  const rows = kp.rows('risicos').filter((r) => r.status !== 'Beheerst' && r.impact === 'Hoog').sort(kp.projSort);
  if (!rows.length) { el.append(kp.el('p', 'empty', 'Geen open risico’s met hoge impact.')); return; }
  rows.forEach((r) => {
    const a = kp.el('div', 'alert warn'); a.tabIndex = 0; a.setAttribute('role', 'button');
    a.append(kp.el('span', '', r.risico), kp.el('span', 'muted', `${kp.projNaam(r.project)} · ${(r.status || 'Open').toLowerCase()}`));
    const go = () => kp.go({ tab: 'risicos' });
    a.addEventListener('click', go); a.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    el.append(a);
  });
});

/* ---------- Taken ---------- */
dash.draw('filter-chip', (el) => {
  const f = kp.s.f; const delen = [];
  if (f.project) delen.push(`project ${kp.projNaam(f.project)}`);
  if (f.ws) delen.push(`werkstroom ${f.ws}`);
  if (f.poort) { const g = kp.rows('poorten').find((x) => x.id === f.poort); delen.push(`poort ${g ? g.naam : f.poort}`); }
  if (f.status) delen.push({ open: 'nog niet klaar', telaat: 'over deadline' }[f.status] || `status ${f.status}`);
  el.textContent = delen.length ? `Gefilterd op ${delen.join(', ')}.` : '';
});
dash.draw('filter-project', (sel) => {
  const p = [...kp.rows('projecten')].sort((a, b) => (a.nr || 0) - (b.nr || 0));
  sel.replaceChildren(new Option('Alle projecten', ''), ...p.map((x) => new Option(x.naam, x.id)));
  sel.value = kp.s.f.project; sel.onchange = () => kp.go({ f: { project: sel.value, ws: '' } });
});
const projectKeuze = (sel) => {
  const keep = sel.value;
  const p = [...kp.rows('projecten')].sort((a, b) => (a.nr || 0) - (b.nr || 0));
  sel.replaceChildren(...p.map((x) => new Option(x.naam, x.id)));
  sel.value = keep || kp.s.f.project || (p[0] ? p[0].id : '');
};
['pk-taak', 'pk-poort', 'pk-kpi', 'pk-risico', 'pk-besluit'].forEach((n) => dash.draw(n, projectKeuze));
dash.draw('filter-ws', (sel) => {
  const ws = [...new Set(kp.mine('taken').filter((r) => !kp.s.f.project || r.project === kp.s.f.project).map((r) => r.werkstroom).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'nl'));
  sel.replaceChildren(new Option('Alle werkstromen', ''), ...ws.map((w) => new Option(w)));
  sel.value = kp.s.f.ws; sel.onchange = () => kp.go({ f: { ws: sel.value } });
});
dash.draw('filter-poort', (sel) => {
  const g = kp.mine('poorten').filter((p) => !kp.s.f.project || p.project === kp.s.f.project).sort((a, b) => (a.nr || 0) - (b.nr || 0));
  sel.replaceChildren(new Option('Alle poorten', ''), ...g.map((p) => new Option(`${p.nr}. ${p.naam}`, p.id)));
  sel.value = kp.s.f.poort; sel.onchange = () => kp.go({ f: { poort: sel.value } });
});
dash.draw('filter-status', (sel) => {
  const opts = [['', 'Alle statussen'], ['open', 'Nog niet klaar'], ['telaat', 'Over deadline'], ['Te doen', 'Te doen'], ['Bezig', 'Bezig'], ['Geblokkeerd', 'Geblokkeerd'], ['Klaar', 'Klaar']];
  sel.replaceChildren(...opts.map(([v, t]) => new Option(t, v)));
  sel.value = kp.s.f.status; sel.onchange = () => kp.go({ f: { status: sel.value } });
});
dash.draw('ws-lijst', (dl) => {
  const ws = [...new Set(kp.mine('taken').map((r) => r.werkstroom).filter(Boolean))].sort();
  dl.replaceChildren(...ws.map((w) => { const o = document.createElement('option'); o.value = w; return o; }));
});
dash.draw('poort-keuze', (sel) => {
  const keep = sel.value;
  sel.replaceChildren(new Option('Geen poort', ''), ...[...kp.mine('poorten')].sort((a, b) => (a.nr || 0) - (b.nr || 0)).map((g) => new Option(`${g.nr}. ${g.naam}`, g.id)));
  if (keep) sel.value = keep;
});

const STATUSSEN = ['Te doen', 'Bezig', 'Geblokkeerd', 'Klaar'];
dash.draw('taken-rijen', (tb) => {
  tb.replaceChildren();
  const t = dash.data('taken');
  const msg = (txt) => { const tr = kp.el('tr'); const td = kp.el('td', 'empty', txt); td.colSpan = 7; tr.append(td); tb.append(tr); };
  if (t.status !== 'ok') { if (t.status === 'error') msg('Taken konden niet laden.'); return; }
  const poorten = kp.rows('poorten');
  const vandaag = vandaagStr();
  const f = kp.s.f;
  let rows = [...kp.mine('taken')];
  if (f.project) rows = rows.filter((r) => r.project === f.project);
  if (f.ws) rows = rows.filter((r) => r.werkstroom === f.ws);
  if (f.poort) rows = rows.filter((r) => r.poort === f.poort);
  if (f.status === 'open') rows = rows.filter((r) => r.status !== 'Klaar');
  else if (f.status === 'telaat') rows = rows.filter((r) => r.status !== 'Klaar' && r.deadline && r.deadline < vandaag);
  else if (f.status) rows = rows.filter((r) => r.status === f.status);
  rows.sort((a, b) => (a.status === 'Klaar') - (b.status === 'Klaar') || String(a.deadline).localeCompare(String(b.deadline)));
  if (!rows.length) { msg(kp.mine('taken').length ? 'Geen taken bij dit filter.' : 'Nog geen taken. Voeg hieronder de eerste toe.'); return; }
  rows.forEach((r) => {
    const tr = kp.el('tr'); tr.dataset.key = r.id;
    if (r.status === 'Klaar') tr.classList.add('done'); else if (r.deadline && r.deadline < vandaag) tr.classList.add('late');
    const g = poorten.find((p) => p.id === r.poort);
    const st = kp.el('td');
    st.append(kp.select(STATUSSEN, STATUSSEN.includes(r.status) ? r.status : 'Te doen', `Status van ${r.taak}`, (v) => kp.save((db) => db.doc(`data/plan/taken/${r.id}`).set({ ...kp.clean(r), status: v }))));
    tr.append(kp.el('td', 'tk', r.taak), kp.el('td', 'pj', kp.projNaam(r.project)), kp.el('td', '', r.werkstroom || ''), kp.el('td', '', r.eigenaar || ''), kp.el('td', 'dl', kp.fmtDate(r.deadline)), kp.el('td', '', g ? `${g.nr}. ${g.naam}` : ''), st);
    tb.append(tr);
  });
});

/* ---------- Poorten ---------- */
dash.draw('poorten-leeg', (el) => { el.textContent = dash.data('poorten').status === 'ok' && !kp.mine('poorten').length ? 'Nog geen poorten. Een poort is een go/no-go-moment met een criterium.' : ''; });
dash.draw('poort-rijen', (tb) => {
  tb.replaceChildren();
  if (dash.data('poorten').status !== 'ok') return;
  const v = kp.rows('poortvoortgang');
  [...kp.mine('poorten')].sort((a, b) => String(a.deadline).localeCompare(String(b.deadline)) || (a.nr || 0) - (b.nr || 0)).forEach((g) => {
    const tr = kp.el('tr'); tr.dataset.key = g.id;
    const x = v.find((y) => y.id === g.id) || { klaar: 0, totaal: 0 };
    const tk = kp.el('td'); const b = kp.el('button', 'linkbtn', `${x.klaar}/${x.totaal} bekijken`); b.type = 'button'; b.onclick = () => kp.go({ tab: 'taken', f: { poort: g.id, ws: '', status: '' } }); tk.append(b);
    const st = kp.el('td'); st.append(kp.select(['Open', 'Gehaald', 'Niet gehaald'], g.status || 'Open', `Status poort ${g.naam}`, (val) => kp.save((db) => db.doc(`data/plan/poorten/${g.id}`).set({ ...kp.clean(g), status: val }))));
    tr.append(kp.el('td', 'num', String(g.nr ?? '')), kp.el('td', '', g.naam), kp.el('td', 'pj', kp.projNaam(g.project)), kp.el('td', '', kp.fmtDate(g.deadline)), kp.el('td', '', g.criterium || ''), tk, st);
    tb.append(tr);
  });
});

/* ---------- KPI's ---------- */
dash.draw('kpis-leeg', (el) => { el.textContent = dash.data('kpis').status === 'ok' && !kp.mine('kpis').length ? 'Nog geen KPI’s. Voeg hieronder de eerste toe.' : ''; });
dash.draw('kpi-rijen', (tb) => {
  tb.replaceChildren();
  if (dash.data('kpis').status !== 'ok') return;
  [...kp.mine('kpis')].sort(kp.projSort).forEach((k) => {
    const tr = kp.el('tr'); tr.dataset.key = k.id;
    const p = k.doel ? Math.max(0, Math.min(1, Number(k.huidig) / Number(k.doel))) : 0;
    const pc = kp.el('td'); const bar = kp.el('div', 'bar'); bar.style.minWidth = '80px'; const fill = kp.el('span'); fill.style.width = `${p * 100}%`; fill.style.background = p >= 1 ? 'var(--color-ok)' : 'var(--pf-acc)'; bar.append(fill); pc.append(bar);
    tr.append(kp.el('td', '', k.kpi), kp.el('td', 'pj', kp.projNaam(k.project)), kp.el('td', 'num', kp.fmtNum(k.huidig)), kp.el('td', 'num', kp.fmtNum(k.doel)), kp.el('td', '', k.eenheid || ''), pc);
    tb.append(tr);
  });
});
dash.draw('kpi-keuze', (sel) => {
  const keep = sel.value;
  sel.replaceChildren(...[...kp.mine('kpis')].sort(kp.projSort).map((r) => new Option(r.kpi, r.id)));
  if (keep) sel.value = keep;
});
dash.draw('historie-rijen', (tb) => {
  tb.replaceChildren();
  if (dash.data('kpihistorie').status !== 'ok') return;
  const rows = [...kp.mine('kpihistorie')].sort((a, b) => String(b.datum).localeCompare(String(a.datum)));
  if (!rows.length) { const tr = kp.el('tr'); const td = kp.el('td', 'empty', 'Nog geen updates. Elke keer dat je een stand bijwerkt, komt die hier.'); td.colSpan = 3; tr.append(td); tb.append(tr); return; }
  rows.slice(0, 50).forEach((h) => { const tr = kp.el('tr'); tr.append(kp.el('td', '', kp.fmtDate(h.datum)), kp.el('td', '', h.kpiNaam), kp.el('td', 'num', kp.fmtNum(h.waarde))); tb.append(tr); });
});

/* ---------- Risico's en besluiten ---------- */
dash.draw('risico-rijen', (tb) => {
  tb.replaceChildren();
  if (dash.data('risicos').status !== 'ok') return;
  const lvl = (v) => v === 'Hoog' ? 's-bad' : (v === 'Middel' ? 's-warn' : 's-ok');
  const rows = [...kp.mine('risicos')].sort(kp.projSort);
  if (!rows.length) { const tr = kp.el('tr'); const td = kp.el('td', 'empty', 'Nog geen risico’s vastgelegd.'); td.colSpan = 6; tr.append(td); tb.append(tr); return; }
  rows.forEach((r) => {
    const tr = kp.el('tr'); tr.dataset.key = r.id;
    const pill = (v) => { const c = kp.el('td'); c.append(kp.el('span', `pill ${lvl(v)}`, v || '—')); return c; };
    const st = kp.el('td'); st.append(kp.select(['Open', 'In behandeling', 'Beheerst'], r.status || 'Open', `Status van risico ${r.nr}`, (v) => kp.save((db) => db.doc(`data/plan/risicos/${r.id}`).set({ ...kp.clean(r), status: v }))));
    tr.append(kp.el('td', '', r.risico), kp.el('td', 'pj', kp.projNaam(r.project)), pill(r.kans), pill(r.impact), kp.el('td', '', r.maatregel || ''), st);
    tb.append(tr);
  });
});
dash.draw('besluit-rijen', (tb) => {
  tb.replaceChildren();
  if (dash.data('besluiten').status !== 'ok') return;
  const rows = [...kp.mine('besluiten')].sort((a, b) => String(b.datum).localeCompare(String(a.datum)));
  if (!rows.length) { const tr = kp.el('tr'); const td = kp.el('td', 'empty', 'Nog geen besluiten vastgelegd. Voeg hieronder het eerste toe.'); td.colSpan = 4; tr.append(td); tb.append(tr); return; }
  rows.forEach((r) => { const tr = kp.el('tr'); tr.append(kp.el('td', '', kp.fmtDate(r.datum)), kp.el('td', '', r.besluit), kp.el('td', 'pj', kp.projNaam(r.project)), kp.el('td', '', r.wie || '')); tb.append(tr); });
});

/* ---------- Formulieren ---------- */
const formulier = (id, maak, na) => {
  const f = document.getElementById(id);
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const res = maak(f.elements);
    if (!res) return;
    const ok = await kp.save(res);
    if (ok && na) na(f.elements);
  });
};
const geldigeDatum = (el) => el.value && el.validity.valid;
const volgendNr = (src) => kp.mine(src).reduce((m, r) => Math.max(m, Number(r.nr) || 0), 0) + 1;

formulier('taak-form', (el) => {
  if (!geldigeDatum(el.deadline)) return null;
  const row = { project: el.project.value, taak: el.taak.value.trim(), werkstroom: el.werkstroom.value.trim(), eigenaar: el.eigenaar.value.trim(), deadline: el.deadline.value, poort: el.poort.value, status: 'Te doen' };
  if (!row.taak || !row.werkstroom) return null;
  return (db) => db.collection('data/plan/taken').add(row);
}, (el) => { el.taak.value = ''; el.deadline.value = ''; });

formulier('poort-form', (el) => {
  if (!geldigeDatum(el.deadline)) return null;
  const row = { project: el.project.value, nr: volgendNr('poorten'), naam: el.naam.value.trim(), deadline: el.deadline.value, criterium: el.criterium.value.trim(), status: 'Open' };
  if (!row.naam) return null;
  return (db) => db.collection('data/plan/poorten').add(row);
}, (el) => { el.naam.value = ''; el.deadline.value = ''; el.criterium.value = ''; });

formulier('kpi-form', (el) => {
  const id = el.kpi.value; const waarde = Number(el.waarde.value);
  const row = kp.mine('kpis').find((k) => k.id === id);
  if (!row || el.waarde.value === '' || !Number.isFinite(waarde)) return null;
  return async (db) => {
    await db.doc(`data/plan/kpis/${id}`).set({ ...kp.clean(row), huidig: waarde });
    await db.collection('data/plan/kpihistorie').add({ kpi: id, kpiNaam: row.kpi, waarde, datum: kp.vandaag() });
  };
}, (el) => { el.waarde.value = ''; });

formulier('kpi-nieuw-form', (el) => {
  const doel = Number(el.doel.value);
  if (!el.kpi.value.trim() || !Number.isFinite(doel)) return null;
  const row = { project: el.project.value, nr: volgendNr('kpis'), kpi: el.kpi.value.trim(), doel, huidig: 0, eenheid: el.eenheid.value.trim() };
  return (db) => db.collection('data/plan/kpis').add(row);
}, (el) => { el.kpi.value = ''; el.doel.value = ''; el.eenheid.value = ''; });

formulier('risico-form', (el) => {
  if (!el.risico.value.trim()) return null;
  const row = { project: el.project.value, nr: volgendNr('risicos'), risico: el.risico.value.trim(), kans: el.kans.value, impact: el.impact.value, maatregel: el.maatregel.value.trim(), status: 'Open' };
  return (db) => db.collection('data/plan/risicos').add(row);
}, (el) => { el.risico.value = ''; el.maatregel.value = ''; });

formulier('besluit-form', (el) => {
  if (!geldigeDatum(el.datum) || !el.besluit.value.trim()) return null;
  const row = { project: el.project.value, datum: el.datum.value, besluit: el.besluit.value.trim(), wie: el.wie.value.trim() };
  return (db) => db.collection('data/plan/besluiten').add(row);
}, (el) => { el.besluit.value = ''; });

/* ---------- Start ---------- */
(() => {
  const h = (location.hash || '').replace('#', '');
  kp.go({ tab: h === 'overzicht' ? 'dashboard' : (kp.TABS.includes(h) ? h : 'dashboard') });
})();
