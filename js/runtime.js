// Eros runtime: inloggen, data uit Supabase en tekenen.
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

const TABELLEN = ['projecten', 'poorten', 'taken', 'kpis', 'kpihistorie', 'risicos', 'besluiten'];
const SYSTEEM = ['aangemaakt', 'bijgewerkt', 'klaar_op'];
const cfg = window.EROS_CONFIG || {};
const lokaal = ['localhost', '127.0.0.1'].includes(location.hostname);
const demo = lokaal && new URLSearchParams(location.search).has('demo');
const $ = (id) => document.getElementById(id);

/* ---------- Gegevens en tekeningen ---------- */
const staat = {};
const berekeningen = {};
const tekeningen = {};
TABELLEN.forEach((t) => { staat[t] = { status: 'loading', data: null }; });

const bereken = (naam) => {
  const def = berekeningen[naam];
  const invoer = def.inputs.map((i) => window.dash.data(i));
  if (invoer.some((x) => x.status === 'loading')) return { status: 'loading', data: null };
  if (invoer.some((x) => x.status !== 'ok')) return { status: 'error', data: null };
  try { return { status: 'ok', data: def.fn(...invoer.map((x) => x.data)) }; } catch (e) { console.error(naam, e); return { status: 'error', data: null }; }
};
const teken = (naam) => {
  const fn = tekeningen[naam];
  if (!fn) return;
  document.querySelectorAll(`[data-draw="${naam}"]`).forEach((el) => { try { fn(el); } catch (e) { console.error('tekening', naam, e); } });
};
window.dash = {
  data: (id) => (berekeningen[id] ? bereken(id) : (staat[id] || { status: 'error', data: null })),
  calc: (naam, def) => { berekeningen[naam] = def; },
  draw: (naam, fn) => { if (fn) tekeningen[naam] = fn; teken(naam); },
  setLink: (deel) => { try { history.replaceState(null, '', `#${deel}`); } catch (e) { /* geen link */ } },
  colors: ['#ece8df']
};
const allesTekenen = () => Object.keys(tekeningen).forEach(teken);

const opschonen = (rij) => { const o = { ...rij }; SYSTEEM.forEach((k) => delete o[k]); return o; };
const leegNaarNull = (obj) => { const o = {}; Object.keys(obj).forEach((k) => { o[k] = obj[k] === '' ? null : obj[k]; }); return o; };
const tabelUitPad = (pad) => { const delen = String(pad).split('/'); return { tabel: delen[2], id: delen[3] }; };

/* ---------- Opslag: Supabase of lokale demo ---------- */
let sb = null;
let demoData = null;

async function laadTabel(t) {
  if (demo) { staat[t] = { status: 'ok', data: (demoData[t] || []).map((r) => ({ ...r })) }; return; }
  const { data, error } = await sb.from(t).select('*');
  staat[t] = error ? { status: 'error', data: null } : { status: 'ok', data: data.map(opschonen) };
  if (error) console.error(t, error);
}
async function schrijf(tabel, rij) {
  if (!TABELLEN.includes(tabel)) throw new Error(`Onbekende tabel ${tabel}`);
  const schoon = leegNaarNull(opschonen(rij));
  if (demo) {
    const lijst = demoData[tabel];
    const i = lijst.findIndex((r) => r.id === schoon.id);
    if (i >= 0) lijst[i] = schoon; else lijst.push(schoon);
  } else {
    const { error } = await sb.from(tabel).upsert(schoon);
    if (error) throw error;
  }
  await laadTabel(tabel);
  allesTekenen();
}
const nieuwId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
const db = {
  doc: (pad) => ({ set: (obj) => { const { tabel, id } = tabelUitPad(pad); return schrijf(tabel, { ...obj, id }); } }),
  collection: (pad) => ({ add: (obj) => { const { tabel } = tabelUitPad(`${pad}/x`); return schrijf(tabel, { ...obj, id: nieuwId() }); } })
};
window.claude = { use: async () => db };
window.erosSupabase = () => sb;

/* ---------- Schermen ---------- */
document.querySelectorAll('.logo-slot').forEach((slot) => slot.replaceWith($('logo').content.cloneNode(true)));

function toonLogin(melding) {
  $('boot').hidden = true; $('app').hidden = true; $('login').hidden = false;
  $('login-fout').textContent = melding || '';
}

let appGeladen = false;
async function toonApp(email) {
  $('boot').hidden = true; $('login').hidden = true; $('app').hidden = false;
  $('wie').textContent = email || '';
  if (!appGeladen) { appGeladen = true; await import('./app.js'); }
  await Promise.all(TABELLEN.map(laadTabel));
  allesTekenen();
}

$('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target; const knop = f.querySelector('button');
  $('login-fout').textContent = ''; knop.disabled = true; knop.textContent = 'bezig…';
  try {
    if (demo) { await toonApp('demo'); return; }
    const { data, error } = await sb.auth.signInWithPassword({ email: f.email.value.trim(), password: f.wachtwoord.value });
    if (error) { toonLogin('E-mail of wachtwoord klopt niet.'); return; }
    await naInloggen(data.session);
  } catch (err) {
    console.error(err); toonLogin('Inloggen lukt nu niet. Probeer het later opnieuw.');
  } finally { knop.disabled = false; knop.textContent = 'inloggen'; }
});

async function naInloggen(sessie) {
  const { data: mag, error } = await sb.rpc('is_eigenaar');
  if (error || mag !== true) {
    await sb.auth.signOut();
    toonLogin('Dit account heeft geen toegang.');
    return;
  }
  await toonApp(sessie.user.email);
}

$('uitloggen').addEventListener('click', async () => {
  if (sb) await sb.auth.signOut();
  location.hash = ''; location.reload();
});

async function start() {
  if (demo) {
    demoData = await (await fetch('demo-data.json')).json();
    toonLogin();
    return;
  }
  if (!cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) {
    $('boot').textContent = 'Nog niet ingesteld: vul js/config.js in.';
    return;
  }
  sb = createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
  const { data: { session } } = await sb.auth.getSession();
  if (session) await naInloggen(session); else toonLogin();
  sb.auth.onAuthStateChange((gebeurtenis) => { if (gebeurtenis === 'SIGNED_OUT') toonLogin(); });
}
start().catch((e) => { console.error(e); $('boot').textContent = 'Er ging iets mis bij het laden.'; });
