'use strict';
require('./src/ednid-crash').install({ app: 'ednid-roms', electron: require('electron') }); // rapports de plantage (launcher)
const { app, BrowserWindow, ipcMain, dialog, shell, nativeImage, net, clipboard } = require('electron');
const { execFile, spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const ednidLink = require('./src/ednid-link'); // compte et thème (launcher Ednid Factory)
const G = require('./src/galerie');
const D = require('./src/depot');
const C = require('./src/cartouches');

// ROM Library s'appelait « Ednid Roms » : les jeux et les réglages déjà là restent où ils sont
const dossierDans = (parent) => {
  const ancien = path.join(parent, 'Ednid Roms');
  return fs.existsSync(ancien) ? ancien : path.join(parent, 'ROM Library');
};
app.setPath('userData', dossierDans(app.getPath('appData')));

const EMULATEUR = 'virtual-gba-ds';
const TELEPHONE = process.platform === 'android';
let win = null;
let ednid = null;
let enLigne = { jeux: [], ignores: [] };
const telecharger = (url, o) => net.fetch(url, o);

/* ------------------------------- Installation d'un jeu ------------------------------- */
const attente = []; // un téléchargement à la fois
let enCours = null;
const annoncer = (canal, d) => { if (win && !win.isDestroyed()) win.webContents.send(canal, d); };
const etatInstallation = () => ({ cle: enCours && enCours.jeu.cle, part: enCours ? enCours.part : 0, attente: attente.map((j) => j.cle) });

function demander(cle) {
  const jeu = enLigne.jeux.find((j) => j.cle === cle);
  if (!jeu) throw new Error("Ce jeu n'est plus dans la bibliothèque en ligne.");
  if ((enCours && enCours.jeu.cle === cle) || attente.some((j) => j.cle === cle)) return;
  attente.push(jeu);
  suivant();
}
async function suivant() {
  if (enCours || !attente.length) return annoncer('installation', etatInstallation());
  const jeu = attente.shift();
  const arret = new AbortController();
  enCours = { jeu, part: 0, arret };
  annoncer('installation', etatInstallation());
  const provisoire = path.join(app.getPath('userData'), 'data', `telechargement.${jeu.ext}`);
  let fin;
  try {
    let vu = 0;
    await D.telecharger(telecharger, jeu, provisoire, {
      signal: arret.signal,
      progression: (part) => {
        enCours.part = part;
        if (Date.now() - vu < 150) return;
        vu = Date.now();
        annoncer('installation', etatInstallation());
      },
    });
    let image = null;
    if (jeu.images[0]) {
      try {
        const r = await telecharger(jeu.images[0]);
        if (r.ok) image = Buffer.from(await r.arrayBuffer());
      } catch {
        /* le jeu s'installe sans son image */
      }
    }
    await G.installer(provisoire, jeu, image);
    fin = { cle: jeu.cle, titre: jeu.titre };
  } catch (e) {
    fs.rmSync(provisoire, { force: true });
    fin = { cle: jeu.cle, titre: jeu.titre, erreur: e.message };
  }
  enCours = null;
  annoncer('installe', { ...fin, galerie: G.lister() });
  suivant();
}
function annuler(cle) {
  const i = attente.findIndex((j) => j.cle === cle);
  if (i >= 0) attente.splice(i, 1);
  else if (enCours && enCours.jeu.cle === cle) enCours.arret.abort();
  annoncer('installation', etatInstallation());
}

/* ------------------------------------ Émulateur ------------------------------------ */
// Ouvert par le launcher, pour que le compte et le temps de jeu suivent
function ouvrirEmulateur() {
  if (process.platform !== 'win32') return shell.openExternal(`ednid-factory://app/${EMULATEUR}`);
  return new Promise((oui, non) => {
    execFile('reg', ['query', 'HKCU\\Software\\Classes\\ednid-factory\\shell\\open\\command', '/ve'], { windowsHide: true }, (e, sortie) => {
      const exe = !e && (/"([^"]+\.exe)"/i.exec(sortie) || [])[1];
      if (!exe || !fs.existsSync(exe)) return non(new Error('Ouvre Virtual GBA / NDS depuis Ednid Factory.'));
      const p = spawn(exe, [`--lancer=${EMULATEUR}`], { detached: true, stdio: 'ignore' });
      p.once('error', () => non(new Error('Ouvre Virtual GBA / NDS depuis Ednid Factory.')));
      p.once('spawn', () => { p.unref(); oui(); });
    });
  });
}

/* --------------------------------------- IPC --------------------------------------- */
function registerIpc() {
  // Les erreurs arrivent dans la page avec leur message, sans l'habillage d'Electron
  const gerer = (canal, fn) => ipcMain.handle(canal, async (_e, ...a) => {
    try {
      return { ok: true, data: await fn(...a) };
    } catch (e) {
      return { ok: false, erreur: e.message };
    }
  });
  const choisirDossier = async (title, ...proprietes) => {
    const r = await dialog.showOpenDialog(win, { title, properties: ['openDirectory', ...proprietes] });
    return r.canceled ? null : r.filePaths[0] || null;
  };
  const ajouter = async (chemins) => ({ ...(await G.ajouter(chemins)), galerie: G.lister() });

  gerer('etat', () => ({ version: app.getVersion(), depot: D.DEPOT, galerie: G.lister() }));
  gerer('actualiser', async () => ({ nouveaux: await G.actualiser(), galerie: G.lister() }));
  gerer('ajouter', async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Ajouter des jeux', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Jeux GB, GBC, GBA et DS', extensions: C.ACCEPTES }] });
    return r.canceled ? null : ajouter(r.filePaths);
  });
  gerer('deposer', (chemins) => ajouter((chemins || []).map(String)));
  gerer('modifier', (id, m) => (G.modifier(id, m || {}), G.lister()));
  gerer('image', (id) => G.image(id));
  gerer('choisir-image', (id, url) => {
    G.mettreImage(id, url ? Buffer.from(String(url).split(',')[1] || '', 'base64') : null);
    return G.lister();
  });
  gerer('montrer', (id) => shell.showItemInFolder(G.jeu(id).fichier));
  gerer('corbeille', async (id) => {
    if (TELEPHONE) { // pas de corbeille : le fichier est supprimé
      fs.rmSync(G.jeu(id).fichier);
      return G.lister();
    }
    try {
      await shell.trashItem(G.jeu(id).fichier);
    } catch {
      throw new Error("Le fichier n'a pas pu être mis à la corbeille. Il est peut-être ouvert dans l'émulateur.");
    }
    return G.lister();
  });

  gerer('dossier:suivre', async () => {
    const d = await choisirDossier('Suivre un dossier de jeux');
    if (!d) return null;
    G.suivre(d);
    return { nouveaux: await G.actualiser(), galerie: G.lister() };
  });
  gerer('dossier:oublier', (d) => (G.neplusSuivre(String(d)), G.lister()));
  gerer('dossier:changer', async () => {
    const d = await choisirDossier('Où ranger tes jeux ?', 'createDirectory'); // sur téléphone : avec le droit d'y écrire
    if (!d) return null;
    G.changerDossier(d);
    return { nouveaux: await G.actualiser(), galerie: G.lister() };
  });
  gerer('dossier:ouvrir', async () => {
    const e = await shell.openPath(G.lister().dossier);
    if (e) throw new Error("Le dossier n'a pas pu être ouvert.");
  });
  gerer('dossier:copier', () => clipboard.writeText(G.lister().dossier));

  gerer('en-ligne', async () => (enLigne = await D.charger(telecharger)));
  gerer('image-en-ligne', async (url) => {
    if (!enLigne.jeux.some((j) => j.images.includes(url))) return '';
    const r = await telecharger(url);
    return r.ok ? G.enUrl(Buffer.from(await r.arrayBuffer())) : '';
  });
  gerer('installer', demander);
  gerer('annuler', annuler);
  gerer('page-ajout', (fiche) => shell.openExternal(D.pageAjout(fiche || {})));

  gerer('emulateur', ouvrirEmulateur);
  gerer('lien', (url) => {
    if (/^https:\/\//i.test(String(url))) return shell.openExternal(url);
  });
}

/* ------------------------------------- Fenêtre ------------------------------------- */
function createWindow() {
  win = new BrowserWindow({
    width: 1240,
    height: 820,
    minWidth: 720,
    minHeight: 520,
    backgroundColor: process.env.EDNID_THEME === 'light' ? '#f3f3f7' : '#0f1117',
    title: 'ROM Library',
    autoHideMenuBar: true,
    icon: path.join(__dirname, 'assets', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
}

const seul = app.requestSingleInstanceLock();
if (!seul) app.quit();
app.on('second-instance', (_e, argv) => {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.focus();
  if (ednid) ednid.handleArgv(argv);
});
app.whenReady().then(() => {
  if (!seul) return;
  if (process.platform === 'win32') app.setAppUserModelId('com.ednidfactory.ednidroms');
  G.init({
    donnees: path.join(app.getPath('userData'), 'data'),
    dossier: TELEPHONE ? '' : dossierDans(app.getPath('documents')), // sur téléphone, l'utilisateur le choisit
    donneesEmulateur: path.join(app.getPath('appData'), 'Virtual GBA DS', 'data'),
  });
  registerIpc();
  ednid = ednidLink.bindElectron({ ipcMain, getWindow: () => win, nativeImage });
  createWindow();
});
app.on('window-all-closed', () => app.quit());
