// eros — widget en wekelijkse melding voor Scriptable (iPhone)
// Widget: zet een Scriptable-widget op je beginscherm en kies dit script.
// Melding: laat de Opdrachten-app dit script wekelijks draaien met parameter "melding".
// Je wachtwoord wordt nergens bewaard: alleen een inlogsleutel in de iOS-sleutelhanger.

const SUPABASE_URL = 'https://dtghgsnbnvigxhmsnpqu.supabase.co';
const SUPABASE_KEY = 'sb_publishable_y6UwXldoaxzmoIZN_kcmow_XP-SH9r9';
const SITE_URL = 'https://mlharmsen05-bot.github.io/eros/';
const SLEUTEL = 'eros_refresh_token';

const KLEUR = {
  bg: new Color('#141414'),
  fg: new Color('#ece8df'),
  muted: new Color('#ece8df', 0.55),
  spoor: new Color('#ece8df', 0.12),
  ok: new Color('#a9d8b6'),
  warn: new Color('#e9c48c'),
  bad: new Color('#ee9c90')
};

/* ---------- Inloggen ---------- */
async function auth(pad, body) {
  const r = new Request(`${SUPABASE_URL}/auth/v1/token?grant_type=${pad}`);
  r.method = 'POST';
  r.headers = { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' };
  r.body = JSON.stringify(body);
  const json = await r.loadJSON();
  if (r.response.statusCode !== 200 || !json.access_token) throw new Error(json.error_description || json.msg || 'Inloggen mislukt');
  Keychain.set(SLEUTEL, json.refresh_token);
  return json.access_token;
}

async function inloggenMetScherm() {
  const a = new Alert();
  a.title = 'eros';
  a.message = 'Log één keer in. Je wachtwoord wordt niet bewaard.';
  a.addTextField('e-mail', 'mlharmsen05@gmail.com');
  a.addSecureTextField('wachtwoord');
  a.addAction('Inloggen');
  a.addCancelAction('Annuleren');
  if (await a.presentAlert() === -1) return null;
  return auth('password', { email: a.textFieldValue(0).trim(), password: a.textFieldValue(1) });
}

async function toegangstoken(magVragen) {
  if (Keychain.contains(SLEUTEL)) {
    try { return await auth('refresh_token', { refresh_token: Keychain.get(SLEUTEL) }); }
    catch (e) { Keychain.remove(SLEUTEL); }
  }
  return magVragen ? inloggenMetScherm() : null;
}

/* ---------- Status ophalen ---------- */
async function haalStatus(token) {
  const r = new Request(`${SUPABASE_URL}/rest/v1/rpc/ero_status`);
  r.method = 'POST';
  r.headers = { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  r.body = '{}';
  const json = await r.loadJSON();
  if (r.response.statusCode !== 200) throw new Error(json.message || 'Status ophalen mislukt');
  return json;
}

/* ---------- Tekenen ---------- */
function balk(breedte, hoogte, delen) {
  const ctx = new DrawContext();
  ctx.size = new Size(breedte, hoogte);
  ctx.opaque = false;
  ctx.respectScreenScale = true;
  const rond = (x, w, kleur) => { const p = new Path(); p.addRoundedRect(new Rect(x, 0, w, hoogte), hoogte / 2, hoogte / 2); ctx.addPath(p); ctx.setFillColor(kleur); ctx.fillPath(); };
  rond(0, breedte, KLEUR.spoor);
  let x = 0;
  delen.forEach(([pct, kleur]) => { const w = Math.max(0, Math.min(breedte - x, breedte * pct / 100)); if (w > 0) { rond(x, Math.max(w, hoogte), kleur); x += w; } });
  return ctx.getImage();
}

function tekst(stack, inhoud, grootte, kleur, vet) {
  const t = stack.addText(String(inhoud));
  t.font = vet ? Font.boldSystemFont(grootte) : Font.mediumSystemFont(grootte);
  t.textColor = kleur || KLEUR.fg;
  t.lineLimit = 1;
  t.minimumScaleFactor = 0.7;
  return t;
}

const datumKort = (iso) => { if (!iso) return ''; const d = new Date(iso); return d.toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' }); };

function maakWidget(s, familie) {
  const w = new ListWidget();
  w.backgroundColor = KLEUR.bg;
  w.url = SITE_URL;
  w.refreshAfterDate = new Date(Date.now() + 30 * 60 * 1000);
  const breed = familie === 'medium' || familie === 'large';
  w.setPadding(14, 16, 14, 16);

  const kop = w.addStack(); kop.centerAlignContent();
  tekst(kop, 'ero', 13, KLEUR.muted, true);
  kop.addSpacer();
  if (s.klaarDezeWeek > 0) tekst(kop, `+${s.klaarDezeWeek} deze week`, 11, KLEUR.ok);

  w.addSpacer(2);
  const rij = w.addStack(); rij.bottomAlignContent();
  const links = rij.addStack(); links.layoutVertically();
  tekst(links, `${s.ero}%`, breed ? 40 : 38, KLEUR.fg, true);
  tekst(links, `${s.klaar} van ${s.totaal} taken`, 11, KLEUR.muted);

  if (breed) {
    rij.addSpacer(14);
    const proj = rij.addStack(); proj.layoutVertically();
    (s.projecten || []).slice(0, 4).forEach((p) => {
      const r = proj.addStack(); r.centerAlignContent();
      tekst(r, p.naam.toLowerCase(), 11, KLEUR.muted);
      r.addSpacer();
      tekst(r, `${p.ero}%`, 11, KLEUR.fg, true);
    });
  }

  w.addSpacer(8);
  const img = w.addImage(balk(breed ? 300 : 130, 6, [[s.ero, KLEUR.ok], [s.bezigPct, KLEUR.warn]]));
  img.imageSize = new Size(breed ? 300 : 130, 6);
  w.addSpacer(8);

  const voet = w.addStack(); voet.centerAlignContent();
  if (s.volgendePoort) tekst(voet, `${s.volgendePoort.naam.toLowerCase()} · ${s.volgendePoort.dagen}d`, 11, KLEUR.muted);
  voet.addSpacer();
  if (s.telaat > 0) tekst(voet, `${s.telaat} te laat`, 11, KLEUR.bad, true);
  return w;
}

function foutWidget(bericht) {
  const w = new ListWidget();
  w.backgroundColor = KLEUR.bg;
  w.url = 'scriptable:///run/' + encodeURIComponent(Script.name());
  tekst(w, 'ero', 13, KLEUR.muted, true);
  w.addSpacer(6);
  const t = w.addText(bericht); t.font = Font.mediumSystemFont(12); t.textColor = KLEUR.fg;
  return w;
}

/* ---------- Melding ---------- */
async function stuurMelding(s) {
  const n = new Notification();
  n.title = `ero ${s.ero}%` + (s.klaarDezeWeek > 0 ? ` · +${s.klaarDezeWeek} afgerond deze week` : ' · deze week niets afgerond');
  const regels = [`${s.klaar} van ${s.totaal} taken klaar, ${s.bezig} bezig.`];
  if (s.telaat > 0) regels.push(`${s.telaat} taken over hun deadline.`);
  if (s.dezeWeekDeadline > 0) regels.push(`${s.dezeWeekDeadline} deadlines komende week.`);
  if (s.volgendePoort) regels.push(`Volgende poort: ${s.volgendePoort.naam} over ${s.volgendePoort.dagen} dagen.`);
  if (s.eerstvolgend && s.eerstvolgend[0]) regels.push(`Eerst: ${s.eerstvolgend[0].taak} (${datumKort(s.eerstvolgend[0].deadline)}).`);
  n.body = regels.join(' ');
  n.openURL = SITE_URL;
  await n.schedule();
}

/* ---------- Start ---------- */
const parameter = (args.shortcutParameter || args.widgetParameter || '').toString().toLowerCase();
const isMelding = parameter.includes('melding');

if (config.runsInWidget) {
  let w;
  try {
    const token = await toegangstoken(false);
    w = token ? maakWidget(await haalStatus(token), config.widgetFamily) : foutWidget('Tik hier om in te loggen.');
  } catch (e) {
    w = foutWidget('Even geen verbinding. Probeert het straks opnieuw.');
  }
  Script.setWidget(w);
} else {
  try {
    const token = await toegangstoken(!isMelding);
    if (!token) {
      if (isMelding) { const n = new Notification(); n.title = 'eros'; n.body = 'Log opnieuw in: open Scriptable en draai het eros-script.'; await n.schedule(); }
    } else {
      const s = await haalStatus(token);
      if (isMelding) await stuurMelding(s);
      else await maakWidget(s, 'medium').presentMedium();
    }
  } catch (e) {
    if (isMelding) { const n = new Notification(); n.title = 'eros'; n.body = `Status ophalen lukte niet: ${e.message}`; await n.schedule(); }
    else { const a = new Alert(); a.title = 'eros'; a.message = e.message; a.addAction('OK'); await a.presentAlert(); }
  }
}
Script.complete();
