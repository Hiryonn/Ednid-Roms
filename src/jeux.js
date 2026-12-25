// Toutes les consoles de la galerie. Les consoles portables GB à DS viennent de cartouches.js, copie de
// Virtual GBA / NDS à garder telle quelle ; ici s'ajoutent les jeux 3DS, GameCube, Wii et Wii U, reconnus
// à leur en-tête. Leur contrôle complet (copie chiffrée, mise à jour…) est fait par leur émulateur.
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const C = require('./cartouches');

const TROIS_DS = ['3ds', 'cci', 'cxi', 'cia', '3dsx', 'zcci', 'zcxi', 'zcia', 'z3dsx'];
const DISQUES = ['iso', 'gcm', 'ciso', 'gcz', 'wbfs', 'wia', 'rvz'];
const WII_U = ['wua', 'wud', 'wux', 'wuhb'];
const MO = 1024 * 1024;

// Sur téléphone, seul Virtual GBA / NDS existe
const ORDINATEUR = process.platform !== 'android';
const ACCEPTES = [...C.ACCEPTES, ...(ORDINATEUR ? [...TROIS_DS, ...DISQUES, 'wad', ...WII_U] : [])];
const portable = (console_) => Object.values(C.CONSOLES).includes(console_);
const REFUS = ORDINATEUR ? "ce fichier n'est pas un jeu d'une console de la galerie." : "ce fichier n'est pas un jeu GB, GBC, GBA ou DS.";
const ABIME = 'ce fichier est vide ou abîmé.';

/* ---------------------------------- Jeux Wii U en dossier ---------------------------------- */
// Un jeu en dossier (code, content, meta) est représenté par son meta.xml
const enDossier = (d) => ['code', 'content', path.join('meta', 'meta.xml')].every((x) => fs.existsSync(path.join(d, x)));
const racine = (f) => path.dirname(path.dirname(f));
const estMeta = (f) => path.basename(f).toLowerCase() === 'meta.xml' && enDossier(racine(f));
function lireMeta(fichier) {
  const xml = fs.readFileSync(fichier, 'utf8');
  const champ = (nom) => ((new RegExp(`<${nom}\\b[^>]*>([^<]*)<`).exec(xml) || [])[1] || '').replace(/&#(x?)([\da-f]+);/gi, (_m, x, n) => String.fromCodePoint(parseInt(n, x ? 16 : 10)))
    .replace(/&(lt|gt|quot|apos|amp);/g, (_m, n) => ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }[n])).replace(/\s+/g, ' ').trim();
  const numero = champ('title_id').toLowerCase();
  if (/^0005000[ce]/.test(numero)) throw new Error("c'est une mise à jour ou un contenu en plus, à installer dans l'émulateur.");
  if (!/^[\da-f]{16}$/.test(numero)) throw new Error(ABIME);
  return { id: crypto.createHash('sha1').update('wiiu' + numero).digest('hex').slice(0, 20), console: 'wiiu', ext: 'dossier', titre: champ('longname_fr') || champ('longname_en') || C.titreDuFichier(path.basename(racine(fichier))) };
}

/* ---------------------------------------- En-têtes ---------------------------------------- */
const latin = (b, d, n) => b.toString('latin1', d, d + n);
// { console, nom, disque } d'un disque GameCube, Wii ou Wii U
function lireDisque(lire) {
  let t = lire(0, 0x100);
  if (t.length < 0x100) throw new Error(ABIME);
  if (latin(t, 0, 4) === 'WUP-') return { console: 'wiiu' };
  const magie = latin(t, 0, 4);
  if (magie === 'CISO') t = lire(0x8000, 0x100);
  else if (magie === 'WBFS') t = lire(2 ** t[8], 0x100);
  else if (magie === 'WIA\x01' || magie === 'RVZ\x01') t = lire(0x58, 0x80);
  else if (t.readUInt32LE(0) === 0xb10bc001) return { console: t.readUInt32LE(4) === 1 ? 'wii' : 'gc' }; // .gcz : le début est compressé
  if (t.length < 0x60) throw new Error(ABIME);
  const wii = t.readUInt32BE(0x18) === 0x5d1c9ea3;
  if (!wii && t.readUInt32BE(0x1c) !== 0xc2339f3d) throw new Error("ce fichier n'est pas un disque GameCube, Wii ou Wii U.");
  return { console: wii ? 'wii' : 'gc', nom: latin(t, 0x20, 0x40).split('\0')[0].trim(), disque: t[6] + 1 };
}
const rond = (n) => Math.ceil(n / 64) * 64;
function lireWad(lire) {
  const t = lire(0, 0x20);
  if (t.length < 0x20 || t.readUInt32BE(0) !== 0x20) throw new Error(ABIME);
  const b = lire(0x40 + rond(t.readUInt32BE(8)) + rond(t.readUInt32BE(12)) + rond(t.readUInt32BE(16)) + 0x18c, 4);
  if (b.length < 4 || ![0x00010001, 0x00010004].includes(b.readUInt32BE(0))) throw new Error("ce .wad n'est pas un jeu WiiWare.");
  return { console: 'wii' };
}
const SIGNATURES = { 0x10003: 0x240, 0x10004: 0x140, 0x10005: 0x80 };
function lire3ds(lire) {
  const t = lire(0, 0x200);
  if (t.length < 0x20) throw new Error(ABIME);
  if (['3DSX', 'Z3DS'].includes(latin(t, 0, 4)) || ['NCSD', 'NCCH'].includes(latin(t, 0x100, 4))) return { console: '3ds' };
  if (t.readUInt32LE(0) !== 0x2020) throw new Error(ABIME);
  // .cia : la fiche du titre dit si c'est un jeu, une mise à jour ou un contenu en plus
  const f = lire(rond(0x2020) + rond(t.readUInt32LE(8)) + rond(t.readUInt32LE(12)), 0x300);
  const d = f.length === 0x300 && SIGNATURES[f.readUInt32BE(0)];
  if (!d) throw new Error(ABIME);
  const genre = f.toString('hex', d + 0x4c, d + 0x50);
  if (['0004000e', '0004008c'].includes(genre)) throw new Error("c'est une mise à jour ou un contenu en plus, à installer dans l'émulateur.");
  if (!['00040000', '00040002'].includes(genre)) throw new Error("ce n'est pas un jeu 3DS.");
  return { console: '3ds' };
}

/* ------------------------------------------ Jeux ------------------------------------------ */
function reconnaitre(fichier) {
  if (ORDINATEUR && estMeta(fichier)) return lireMeta(fichier);
  const ext = C.extension(fichier);
  if (C.ACCEPTES.includes(ext)) return C.reconnaitre(fichier);
  if (['7z', 'rar'].includes(ext)) throw new Error("décompresse d'abord cette archive.");
  if (!ACCEPTES.includes(ext)) throw new Error(REFUS);
  const fd = fs.openSync(fichier, 'r');
  try {
    const { size: taille } = fs.fstatSync(fd);
    const lire = (debut, n) => {
      const b = Buffer.alloc(Math.max(0, Math.min(n, taille - debut)));
      return b.subarray(0, b.length && fs.readSync(fd, b, 0, b.length, debut));
    };
    if (!taille) throw new Error(ABIME);
    const infos = TROIS_DS.includes(ext) ? lire3ds(lire) : DISQUES.includes(ext) ? lireDisque(lire) : ext === 'wad' ? lireWad(lire) : { console: 'wiiu' };
    const h = crypto.createHash('sha1').update(lire(0, MO));
    if (taille > MO) h.update(lire(Math.max(MO, taille - MO), MO));
    let titre = C.titreDuFichier(path.basename(fichier).replace(/\.nkit(?=\.[^.]+$)/i, '').replace(/[ ._-]*decrypted(?=\.[^.]+$)/i, ''));
    if (infos.nom && (!/\p{L}{3}/u.test(titre) || /^([A-Z0-9]{6}|(game|disc|jeu)\d*)$/i.test(titre))) titre = infos.nom;
    if (infos.disque > 1) titre += ` (disque ${infos.disque})`;
    return { id: h.update(String(taille)).digest('hex').slice(0, 20), console: infos.console, ext, titre, taille };
  } finally {
    fs.closeSync(fd);
  }
}

function chercher(dossier, profondeur = 5) {
  if (ORDINATEUR && enDossier(dossier)) return [path.join(dossier, 'meta', 'meta.xml')];
  let liste = [];
  try {
    liste = fs.readdirSync(dossier, { withFileTypes: true });
  } catch {
    return [];
  }
  return liste.filter((f) => !f.name.startsWith('.')).flatMap((f) => {
    const p = path.join(dossier, f.name);
    if (f.isDirectory()) return profondeur && f.name !== 'Nintendo 3DS' ? chercher(p, profondeur - 1) : [];
    return ACCEPTES.includes(C.extension(f.name)) ? [p] : [];
  });
}

// Ce qu'on montre, met à la corbeille ou donne à l'émulateur : le dossier entier pour un jeu en dossier
const emplacement = (j) => (j.ext === 'dossier' ? racine(j.fichier) : j.fichier);

module.exports = { ACCEPTES, portable, reconnaitre, chercher, emplacement };
