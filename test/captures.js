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
const cp = require('child_process'); // le launcher n'existe pas ici : EDNID_OUVRIR le remplace s'il est donné
const execFile = cp.execFile;
let lance = '';
cp.execFile = (c, a, ...r) => {
  if (c !== 'open') return execFile(c, a, ...r);
  lance = a[a.length - 1];
  if (process.env.EDNID_OUVRIR) cp.spawn(process.env.EDNID_OUVRIR, [lance.replace('--lancer=', ''), app.getPath('appData')], { stdio: 'inherit' });
  return r[r.length - 1](null);
};
const E = require('../src/emulateurs');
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
  for (let i = 0; i < 100 && (await n('.place-installer [data-jouer]')) < jeux.length; i++) await attendre(200);
  verifier('installation', (await n('.place-installer [data-jouer]')) === jeux.length, `${await n('.place-installer [data-jouer]')}/${jeux.length}`);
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
  // Un jeu s'ouvre dans son émulateur, ou sa page est proposée
  const appData = app.getPath('appData');
  const launcher = (installed) => { fs.mkdirSync(path.join(appData, 'ednid-factory'), { recursive: true }); fs.writeFileSync(path.join(appData, 'ednid-factory', 'library.json'), JSON.stringify({ installed })); };
  launcher({});
  await cliquer('.carte [data-jouer]');
  await attendre(400);
  verifier('émulateur absent', (await n('[data-boutique="virtual-gba-ds"]')) === 1);
  await photo('11-absent');
  await cliquer('[data-boutique]');
  verifier('page de la Boutique', ouvert === 'ednid-factory://app/virtual-gba-ds', ouvert);
  launcher(Object.fromEntries(Object.keys(E.EMULATEURS).map((id) => [id, { path: sortie }])));
  await attendre(1500);
  await cliquer('.carte [data-jouer]');
  await attendre(400);
  verifier('jeu ouvert', lance === '--lancer=virtual-gba-ds' && !(await n('.voile')), lance);
  await photo('12-ouvert');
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
  // Jeux 3DS, GameCube, Wii et Wii U : ajoutés sans copie
  const disque = (m, ou) => { const b = Buffer.alloc(0x400); b.write('GAAE01'); b.writeUInt32BE(m, ou); return b; };
  const amateur = Buffer.alloc(0x400);
  amateur.write('3DSX'); // programme amateur, sans en-tête de cartouche
  const gros = [['Essai 3DS.3dsx', amateur], ['Essai GameCube.iso', disque(0xc2339f3d, 0x1c)], ['Essai Wii.iso', disque(0x5d1c9ea3, 0x18)], ['Essai Wii U.wua', Buffer.alloc(400, 3)]].map(([nom, b]) => { const f = path.join(sortie, nom); fs.writeFileSync(f, b); return f; });
  dialog.showOpenDialog = async () => ({ canceled: false, filePaths: gros });
  w.setSize(1240, 1500);
  await cliquer('[data-action="ajouter"]');
  await attendre(600);
  verifier('gros jeux', (await n('.rubrique')) >= 5 && (await n('.carte')) === jeux.length + 4, String(await n('.carte')));
  await photo('13-toutes');
  for (const [titre, id] of [['Essai 3DS', 'virtual-3ds'], ['Essai GameCube', 'virtual-gamecube-wii']]) {
    await cliquer(`[aria-label="Jouer à ${titre}"]`);
    await attendre(1800);
    verifier(titre, lance === `--lancer=${id}`, lance);
    if (!process.env.EDNID_OUVRIR) continue;
    for (let i = 0; i < 60 && E.enAttente(id, appData); i++) await attendre(500);
    await attendre(1500);
    const b = JSON.parse(fs.readFileSync(path.join(appData, E.EMULATEURS[id].donnees, 'data', 'bibliotheque.json'), 'utf8'));
    verifier(`${titre} reçu par l'émulateur`, Object.values(b.jeux).some((j) => j.fichier.includes(titre)));
  }
}
require('../main.js');
