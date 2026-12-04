// Eros — document "Totaaloverzicht".
// Het document staat versleuteld in de (openbare) repo: docs/totaaloverzicht.enc.json.
// Alleen na inloggen kan Eros het openen: de geheime sleutel staat in Supabase (tabel sleutels, alleen eigenaar).
// Nieuwe versies komen als pull request (branch document/...). Goedkeuren = de pull request samenvoegen.

import { render, el } from './document-weergave.js';

const REPO = 'mlharmsen05-bot/eros';
const BESTAND = 'docs/totaaloverzicht.enc.json';
const SLEUTELNAAM = 'document-prive';
const b64naarBytes = (b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0));

/* ---------- Sleutel en ontsleutelen ---------- */
async function priveSleutel() {
  const sb = window.erosSupabase && window.erosSupabase();
  if (!sb) throw new Error('geen verbinding');
  const { data, error } = await sb.from('sleutels').select('waarde').eq('naam', SLEUTELNAAM).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return crypto.subtle.importKey('jwk', data.waarde, { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['decrypt']);
}
async function ontsleutel(pakket, sleutel) {
  const aesRuw = await crypto.subtle.decrypt({ name: 'RSA-OAEP' }, sleutel, b64naarBytes(pakket.sleutel));
  const aes = await crypto.subtle.importKey('raw', aesRuw, 'AES-GCM', false, ['decrypt']);
  const platte = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64naarBytes(pakket.iv) }, aes, b64naarBytes(pakket.data));
  return JSON.parse(new TextDecoder().decode(platte));
}
async function haal(url) {
  const r = await fetch(url, { cache: 'no-store' });
  if (!r.ok) throw new Error(`${r.status}`);
  return r.json();
}

/* ---------- Eenmalig: sleutel aanmaken ---------- */
async function maakSleutel(wortel) {
  const sb = window.erosSupabase();
  const paar = await crypto.subtle.generateKey({ name: 'RSA-OAEP', modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['encrypt', 'decrypt']);
  const prive = await crypto.subtle.exportKey('jwk', paar.privateKey);
  const publiek = await crypto.subtle.exportKey('jwk', paar.publicKey);
  const { error } = await sb.from('sleutels').upsert({ naam: SLEUTELNAAM, waarde: prive });
  if (error) throw error;
  const tekst = JSON.stringify({ kty: publiek.kty, n: publiek.n, e: publiek.e, alg: publiek.alg });
  wortel.replaceChildren();
  const k = el('div', 'card');
  k.append(el('div', 'muted', 'sleutel aangemaakt'));
  k.append(el('p', 'doc-p', 'De geheime sleutel staat nu veilig in Supabase. Kopieer de publieke sleutel hieronder en plak die in de chat met Claude. Daarmee versleutelt Claude het document; de publieke sleutel mag gezien worden.'));
  const ta = el('textarea', 'doc-sleutel'); ta.readOnly = true; ta.value = tekst;
  const knop = el('button', 'primary', 'kopieer publieke sleutel'); knop.type = 'button';
  knop.onclick = async () => { try { await navigator.clipboard.writeText(tekst); knop.textContent = 'gekopieerd'; } catch (e) { ta.select(); } };
  k.append(ta, knop);
  wortel.append(k);
}

/* ---------- Openstaande versie (pull request) ---------- */
async function openstaandeVersie() {
  try {
    const prs = await haal(`https://api.github.com/repos/${REPO}/pulls?state=open&per_page=20`);
    const pr = prs.find((p) => String(p.head && p.head.ref).startsWith('document/'));
    return pr ? { nummer: pr.number, url: pr.html_url, branch: pr.head.ref } : null;
  } catch (e) { return null; }
}

/* ---------- Openen ---------- */
let bezig = false;
let geladen = false;
async function open(forceer) {
  const wortel = document.getElementById('doc-root');
  if (!wortel || bezig || (geladen && !forceer)) return;
  bezig = true;
  wortel.replaceChildren(el('div', 'dash-skeleton'));
  try {
    const sleutel = await priveSleutel();
    if (!sleutel) {
      wortel.replaceChildren();
      const k = el('div', 'card');
      k.append(el('div', 'muted', 'eenmalig instellen'));
      k.append(el('p', 'doc-p', 'Het document staat versleuteld in de site. Maak eenmalig een sleutel aan; de geheime helft blijft in jouw Supabase, achter je login.'));
      const knop = el('button', 'primary', 'sleutel aanmaken'); knop.type = 'button';
      knop.onclick = async () => { knop.disabled = true; try { await maakSleutel(wortel); } catch (e) { console.error(e); k.append(el('p', 'login-fout', 'Aanmaken lukte niet. Is supabase/document.sql al uitgevoerd?')); knop.disabled = false; } };
      k.append(knop); wortel.append(k);
      return;
    }
    const pr = await openstaandeVersie();
    let actief = null;
    try { actief = await ontsleutel(await haal(BESTAND), sleutel); } catch (e) { console.warn('geen actieve versie', e); }
    let nieuw = null;
    if (pr) { try { nieuw = await ontsleutel(await haal(`https://raw.githubusercontent.com/${REPO}/${pr.branch}/${BESTAND}`), sleutel); } catch (e) { console.warn('voorstel niet te lezen', e); } }

    const toon = (doc, alsVoorstel) => {
      const m = el('div', 'doc-melding');
      if (nieuw && pr) {
        if (alsVoorstel) {
          m.append(el('span', '', `Voorbeeld van versie ${nieuw.meta.versie}, nog niet goedgekeurd.`));
          const g = el('a', 'primary doc-knop', 'goedkeuren op github'); g.href = `${pr.url}#partial-pull-merging`; g.target = '_blank'; g.rel = 'noopener';
          const t = el('button', 'ghost', 'terug naar huidige versie'); t.type = 'button'; t.onclick = () => toon(actief || nieuw, false);
          m.append(g); if (actief) m.append(t);
        } else {
          m.append(el('span', '', `Versie ${nieuw.meta.versie} wacht op je goedkeuring.`));
          const v = el('button', 'primary', 'bekijk wijzigingen'); v.type = 'button'; v.onclick = () => toon(nieuw, true);
          m.append(v);
        }
      }
      render(doc, wortel, { melding: m.childElementCount ? m : null });
    };
    if (actief) toon(actief, false);
    else if (nieuw) toon(nieuw, true);
    else wortel.replaceChildren(el('p', 'empty', 'Er is nog geen versie van het document gepubliceerd.'));
    geladen = true;
  } catch (e) {
    console.error(e);
    wortel.replaceChildren(el('p', 'empty', 'Het document kon niet worden geopend.'));
  } finally { bezig = false; }
}

window.erosDocument = { open };
