// Ouvre un jeu dans l'émulateur Ednid de sa console.
//   PC et Mac : le jeu est noté dans a-ouvrir.json, dans les données de l'émulateur, puis le launcher ouvre
//               l'émulateur (le compte et le temps de jeu suivent) ; l'émulateur efface la note en la lisant
//   Android   : le fichier est passé directement à l'application
'use strict';
const { execFile, spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const EMULATEURS = {
  'virtual-gba-ds': { nom: 'Virtual GBA / NDS', consoles: ['gb', 'gbc', 'gba', 'ds'], donnees: 'Virtual GBA DS', android: 'com.ednidfactory.virtualgbads' },
  'virtual-3ds': { nom: 'Virtual 3DS', consoles: ['3ds'], donnees: 'Virtual 3DS' },
  'virtual-gamecube-wii': { nom: 'Virtual GameCube / Wii / Wii U', consoles: ['gc', 'wii', 'wiiu'], donnees: 'Virtual GameCube Wii' },
};
const CATALOGUE = 'https://raw.githubusercontent.com/Hiryonn/ednid-factory/main/catalog.json';
const NOTE = 'a-ouvrir.json';
const emulateurDe = (console_) => Object.keys(EMULATEURS).find((id) => EMULATEURS[id].consoles.includes(console_));

const lireJson = (f) => {
  try {
    return JSON.parse(fs.readFileSync(f, 'utf8'));
  } catch {
    return null;
  }
};
// true, false, ou null quand les données du launcher ne se lisent pas
function installe(id, appData) {
  const etats = ['Ednid Factory', 'ednid-factory'].map((d) => lireJson(path.join(appData, d, 'library.json'))).filter(Boolean);
  if (!etats.length) return null;
  return etats.some((e) => (e.installed && e.installed[id] && fs.existsSync(e.installed[id].path || '')) || (e.custom || []).some((c) => c.id === id));
}
// « Installe-le » n'a de sens que s'il est dans la Boutique ; sans réponse, on suppose que oui
async function dansLaBoutique(id, fetch) {
  try {
    const c = await (await fetch(CATALOGUE)).json();
    return (c.apps || c).some((a) => a.id === id);
  } catch {
    return true;
  }
}

const SANS_LAUNCHER = "Ednid Factory est introuvable. Ouvre l'émulateur toi-même : le jeu s'y lancera s'il est ouvert dans les 3 minutes.";
function executer(commande, args) {
  return new Promise((oui, non) => {
    const p = spawn(commande, args, { detached: true, stdio: 'ignore' });
    p.once('error', () => non(new Error(SANS_LAUNCHER)));
    p.once('spawn', () => { p.unref(); oui(); });
  });
}
async function lancer(id) {
  if (process.platform === 'win32') {
    const sortie = await new Promise((oui) => execFile('reg', ['query', 'HKCU\\Software\\Classes\\ednid-factory\\shell\\open\\command', '/ve'], { windowsHide: true }, (e, s) => oui(e ? '' : s)));
    const exe = (/"([^"]+\.exe)"/i.exec(sortie) || [])[1];
    if (!exe || !fs.existsSync(exe)) throw new Error(SANS_LAUNCHER);
    return executer(exe, [`--lancer=${id}`]);
  }
  // Mac : « open -n » transmet la demande même si le launcher est déjà ouvert
  return new Promise((oui, non) => execFile('open', ['-n', '-b', 'com.ednidfactory.launcher', '--args', `--lancer=${id}`], (e) => (e ? non(new Error(SANS_LAUNCHER)) : oui())));
}

// Renvoie { ouvert, id, nom } ou { ouvert: false, id, nom, sorti } s'il faut d'abord installer l'émulateur
async function ouvrir(jeu, { appData, fetch, shell, lanceur = lancer }) {
  const id = emulateurDe(jeu.console);
  const e = EMULATEURS[id];
  const infos = { id, nom: e.nom };
  if (process.platform === 'android') return { ...infos, ouvert: await shell.ouvrirAvec(e.android, jeu.fichier, jeu.id), sorti: true };
  if (installe(id, appData) === false) return { ...infos, ouvert: false, sorti: await dansLaBoutique(id, fetch) };
  const dossier = path.join(appData, e.donnees);
  fs.mkdirSync(dossier, { recursive: true });
  const note = path.join(dossier, NOTE);
  fs.writeFileSync(note + '.tmp', JSON.stringify({ fichier: jeu.fichier, id: jeu.id, date: Date.now() }));
  fs.renameSync(note + '.tmp', note);
  await lanceur(id);
  return { ...infos, ouvert: true };
}
// Toujours là longtemps après : cette version de l'émulateur ne sait pas encore recevoir un jeu
const enAttente = (id, appData) => fs.existsSync(path.join(appData, EMULATEURS[id].donnees, NOTE));

module.exports = { EMULATEURS, emulateurDe, ouvrir, enAttente };
