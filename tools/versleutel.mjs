#!/usr/bin/env node
// Zet het Totaaloverzicht (markdown) om naar Eros-blokken en versleutelt het.
// Gebruik:
//   node tools/versleutel.mjs bron.md                 -> schrijft docs/totaaloverzicht.enc.json
//   node tools/versleutel.mjs bron.md --plat uit.json -> alleen omzetten, onversleuteld (NOOIT committen)
// De bron (platte tekst) hoort NIET in deze openbare repo. Alleen het versleutelde bestand.
//
// Markdown-regels:
//   ```meta {json}```      titel, ondertitel, versie, datum, kerncijfers[], wijzigingen[]
//   ```grafiek {json}```   { titel, eenheid, labels[], reeksen:[{naam, waarden[], kleur}], gestapeld }
//   ```kpi [json]```       [{ label, waarde, toelichting }]
//   ## kop = hoofdstuk, ### = paragraaf, #### = subparagraaf (automatisch genummerd)
//   > tekst = notitie, - / 1. = lijsten, | tabellen |, --- = lijn

import { readFileSync, writeFileSync } from 'node:fs';
import { webcrypto as crypto } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const hier = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(hier, '..');

export function zetOm(md) {
  const regels = md.replace(/\r/g, '').split('\n');
  const blokken = [];
  let meta = {};
  let i = 0;
  const celSplit = (r) => r.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
  while (i < regels.length) {
    const r = regels[i];
    if (!r.trim()) { i += 1; continue; }
    const fence = r.match(/^```(\w+)?\s*$/);
    if (fence) {
      const soort = fence[1] || '';
      const inhoud = [];
      i += 1;
      while (i < regels.length && !/^```\s*$/.test(regels[i])) { inhoud.push(regels[i]); i += 1; }
      i += 1;
      const tekst = inhoud.join('\n');
      if (soort === 'meta') meta = JSON.parse(tekst);
      else if (soort === 'grafiek') blokken.push({ t: 'grafiek', spec: JSON.parse(tekst) });
      else if (soort === 'kpi') blokken.push({ t: 'kpi', items: JSON.parse(tekst) });
      else blokken.push({ t: 'p', tekst: `\`${tekst}\`` });
      continue;
    }
    const h = r.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      if (h[1].length === 1) { if (!meta.titel) meta.titel = h[2]; }
      else blokken.push({ t: 'h', niveau: h[1].length - 1, tekst: h[2].trim() });
      i += 1; continue;
    }
    if (/^---+\s*$/.test(r)) { blokken.push({ t: 'lijn' }); i += 1; continue; }
    if (/^\s*\|/.test(r)) {
      const tab = [];
      while (i < regels.length && /^\s*\|/.test(regels[i])) { tab.push(regels[i]); i += 1; }
      const rijen = tab.filter((x) => !/^\s*\|[\s:|-]+\|\s*$/.test(x)).map(celSplit);
      blokken.push({ t: 'tabel', kop: rijen[0], rijen: rijen.slice(1) });
      continue;
    }
    if (/^>\s?/.test(r)) {
      const t = [];
      while (i < regels.length && /^>\s?/.test(regels[i])) { t.push(regels[i].replace(/^>\s?/, '')); i += 1; }
      blokken.push({ t: 'noot', tekst: t.join(' ') });
      continue;
    }
    const lijst = r.match(/^(\s*)([-*]|\d+\.)\s+(.*)$/);
    if (lijst) {
      const geordend = /\d/.test(lijst[2]);
      const items = [];
      while (i < regels.length) {
        const m = regels[i].match(/^(\s*)([-*]|\d+\.)\s+(.*)$/);
        if (m) {
          if (m[1].length >= 2 && items.length) items.at(-1).sub.push(m[3]);
          else items.push({ tekst: m[3], sub: [] });
          i += 1;
        } else if (regels[i].trim() && /^\s{2,}\S/.test(regels[i]) && items.length) {
          const doel = items.at(-1).sub.length ? items.at(-1).sub : null;
          if (doel) doel[doel.length - 1] += ` ${regels[i].trim()}`; else items.at(-1).tekst += ` ${regels[i].trim()}`;
          i += 1;
        } else break;
      }
      blokken.push({ t: geordend ? 'ol' : 'ul', items });
      continue;
    }
    const p = [];
    while (i < regels.length && regels[i].trim() && !/^(#{1,4}\s|```|\s*\||>|---|\s*([-*]|\d+\.)\s)/.test(regels[i])) { p.push(regels[i].trim()); i += 1; }
    if (p.length) blokken.push({ t: 'p', tekst: p.join(' ') });
    else i += 1;
  }
  return { meta, blokken };
}

const b64 = (u) => Buffer.from(new Uint8Array(u)).toString('base64');

export async function versleutel(doc, publiekeJwk) {
  const pub = await crypto.subtle.importKey('jwk', { ...publiekeJwk, ext: true }, { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['encrypt']);
  const aes = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aes, new TextEncoder().encode(JSON.stringify(doc)));
  const ruw = await crypto.subtle.exportKey('raw', aes);
  const sleutel = await crypto.subtle.encrypt({ name: 'RSA-OAEP' }, pub, ruw);
  return { v: 1, alg: 'RSA-OAEP-256 + AES-256-GCM', sleutel: b64(sleutel), iv: b64(iv), data: b64(data) };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const [bron, optie, uit] = process.argv.slice(2);
  if (!bron) { console.error('gebruik: node tools/versleutel.mjs bron.md [--plat uit.json]'); process.exit(1); }
  const doc = zetOm(readFileSync(bron, 'utf8'));
  if (!doc.meta.versie) { console.error('meta.versie ontbreekt'); process.exit(1); }
  if (optie === '--plat') { writeFileSync(uit, JSON.stringify(doc, null, 2)); console.log(`plat: ${uit} (${doc.blokken.length} blokken)`); process.exit(0); }
  const jwk = JSON.parse(readFileSync(path.join(repo, 'docs', 'publieke-sleutel.json'), 'utf8'));
  const pakket = await versleutel(doc, jwk);
  writeFileSync(path.join(repo, 'docs', 'totaaloverzicht.enc.json'), `${JSON.stringify(pakket)}\n`);
  console.log(`versleuteld: docs/totaaloverzicht.enc.json (versie ${doc.meta.versie}, ${doc.blokken.length} blokken)`);
}
