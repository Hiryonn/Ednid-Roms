// Ouvre le vrai logiciel avec un faux GitHub et de vrais jeux libres, installe, range et photographie :
//   electron test/captures.js <jeux.json> <dossier de sortie>
//   jeux.json : [{ titre, auteur, licence, source, description, rom, images: [] }], chemins complets
'use strict';
const { app, protocol, dialog, shell } = require('electron');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const [liste, sortie] = process.argv.slice(-2).map((p) => path.resolve(p));
const jeux = JSON.parse(fs.readFileSync(liste, 'utf8'));
fs.mkdirSync(sortie, { recursive: true });
for (const n of ['userData', 'documents', 'appData']) app.setPath(n, path.join(sortie, n));
process.env.EDNID_DATA_DIR = path.join(sortie, 'launcher');
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
let rate = 0;
const verifier = (nom, ok, detail = '') => { console.log(`${ok ? 'ok ' : 'NON'} ${nom} ${detail}`); if (!ok) rate++; };
let ouvert = '';
shell.openExternal = async (u) => { ouvert = u; };

const D = require('../src/depot');
const fichiers = new Map();
const releases = jeux.map((j, i) => {
  const joindre = (f) => {
    const nom = `${i}-${path.basename(f).replace(/[^\w.-]/g, '_')}`;
    const u = `https://github.com/${D.DEPOT}/releases/download/jeu-${i}/${nom}`;
    fichiers.set(u, f);
    const b = fs.readFileSync(f);
    return { name: nom, size: b.length, digest: 'sha256:' + crypto.createHash('sha256').update(b).digest('hex'), browser_download_url: u };
  };
  return { tag_name: `jeu-${i}`, name: j.titre, published_at: '2026-12-24T10:00:00Z', body: `Auteur : ${j.auteur}\nLicence : ${j.licence}\nSource : ${j.source}\n\n${j.description}`, assets: [j.rom, ...j.images].map(joindre) };
});
releases.push({ tag_name: 'sans', name: 'Jeu sans licence', body: 'Auteur : X', assets: releases[0].assets });
app.whenReady().then(() => protocol.handle('https', async (r) => {
  if (r.url.startsWith('https://api.github.com/')) return Response.json(releases);
  if (!fichiers.has(r.url)) return new Response('', { status: 404 });
  return new Response(fs.readFileSync(fichiers.get(r.url)));
}));

app.on('browser-window-created', (_e, w) => {
  w.webContents.on('console-message', (_ev, n, m) => { if (n >= 2) console.log('[page]', m); });
  w.webContents.once('did-finish-load', () => essai(w).catch((e) => { console.error(e); rate++; }).finally(() => app.exit(rate ? 1 : 0)));
});
async function essai(w) {
  const js = (c) => w.webContents.executeJavaScript(c, true);
  const photo = async (nom) => { await attendre(400); fs.writeFileSync(path.join(sortie, nom + '.png'), (await w.webContents.capturePage()).toPNG()); };
  const cliquer = (s) => js(`document.querySelector(${JSON.stringify(s)}).click()`);
  const n = (s) => js(`document.querySelectorAll(${JSON.stringify(s)}).length`);
  await attendre(900);
  await photo('1-vide');
  await cliquer('.nav-link[data-go="enligne"]');
  await attendre(700);
  verifier('bibliothèque en ligne', (await n('[data-installer]')) === jeux.length);
  await photo('2-en-ligne');
  await cliquer('[data-detail]');
  await photo('3-detail');
  await cliquer('[data-action="fermer"]');
  await js(`document.querySelectorAll('[data-installer]').forEach((b) => b.click())`);
  for (let i = 0; i < 100 && (await n('.place-installer [data-fiche]')) < jeux.length; i++) await attendre(200);
  verifier('installation', (await n('.place-installer [data-fiche]')) === jeux.length, `${await n('.place-installer [data-fiche]')}/${jeux.length}`);
  await photo('4-installes');
  await cliquer('.nav-link[data-go="galerie"]');
  w.setSize(1240, 1500); // toutes les cartes à l'écran : leurs images se chargent
  await attendre(3500);
  verifier('galerie', (await n('.carte')) === jeux.length);
  verifier('images', (await n('.carte .pochette img')) === jeux.filter((j) => /\.(png|jpe?g|gif|webp)$/i.test(j.images[0])).length, String(await n('.carte .pochette img')));
  w.setSize(1240, 820);
  await cliquer('[data-favori]');
  await attendre(200);
  verifier('favori', (await n('.coeur.oui')) === 1);
  await photo('5-galerie');
  await cliquer('.carte [data-fiche]');
  await photo('6-fiche');
  await cliquer('[data-option="renommer"]');
  await js(`document.querySelector('#formNom input').value = 'Renommé'; document.querySelector('#formNom button').click()`);
  await attendre(300);
  verifier('renommer', await js(`document.querySelector('.fiche h2').textContent === 'Renommé'`));
  await cliquer('[data-action="fermer"]');
  await js(`(() => { const r = document.querySelector('#recherche'); r.value = 'renomme'; r.dispatchEvent(new Event('input')); })()`);
  verifier('recherche sans accents', (await n('.carte')) === 1);
  await js(`(() => { const r = document.querySelector('#recherche'); r.value = ''; r.dispatchEvent(new Event('input')); })()`);
  dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [jeux[0].rom] });
  await cliquer('[data-action="ajouter"]');
  await attendre(400);
  verifier('déjà là', await js(`document.querySelector('#toast').textContent.includes('déjà là')`));
  await cliquer('.nav-link[data-go="reglages"]');
  verifier('jeu sans licence écarté', (await n('.ignores li')) === 1);
  await attendre(2600);
  await photo('7-reglages');
  await cliquer('[data-action="proposer"]');
  await photo('8-ajout');
  await js(`(() => { const f = document.querySelector('#formAjout'); f.titre.value = 'Essai'; f.auteur.value = 'A'; f.licence.value = 'MIT'; f.source.value = 'https://a.fr'; f.querySelector('button').click(); })()`);
  await attendre(200);
  verifier('page GitHub', ouvert.startsWith(`https://github.com/${D.DEPOT}/releases/new?tag=essai`), ouvert);
  await js(`document.documentElement.dataset.theme = 'light'`);
  await cliquer('.nav-link[data-go="galerie"]');
  await photo('9-clair');
  w.setSize(740, 700);
  await photo('10-etroit');
}
require('../main.js');
