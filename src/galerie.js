// Galerie : un dossier rangé par console, plus les dossiers suivis (lus sur place, jamais modifiés).
// Les jeux 3DS, GameCube, Wii et Wii U, trop gros pour être copiés, restent toujours à leur place.
//   galerie.json        dossiers, noms, favoris et jeux installés depuis la bibliothèque en ligne
//   images/<jeu>        image choisie ou reçue avec le jeu
'use strict';
const fs = require('fs');
const path = require('path');
const C = require('./cartouches');
const J = require('./jeux');

const RANGEMENT = { gb: 'Game Boy', gbc: 'Game Boy Color', gba: 'Game Boy Advance', ds: 'Nintendo DS' };
let base;
let emulateurs; // données des émulateurs, seulement lues : [Virtual GBA / NDS, puis les autres]
let etat = { dossier: '', suivis: [], jeux: {}, installes: {} };

function garder() {
  const f = path.join(base, 'galerie.json');
  fs.writeFileSync(f + '.tmp', JSON.stringify(etat));
  if (fs.existsSync(f)) fs.copyFileSync(f, f + '.ancien');
  fs.renameSync(f + '.tmp', f);
}
function init({ donnees, dossier, donneesEmulateurs }) {
  base = donnees;
  emulateurs = donneesEmulateurs;
  fs.mkdirSync(path.join(base, 'images'), { recursive: true });
  etat = { dossier, suivis: [], jeux: {}, installes: {} };
  for (const f of ['galerie.json', 'galerie.json.ancien']) {
    try {
      Object.assign(etat, JSON.parse(fs.readFileSync(path.join(base, f), 'utf8')));
      break;
    } catch {
      /* absent ou abîmé */
    }
  }
}

// Une seule opération sur les fichiers à la fois
let file = Promise.resolve();
const aSonTour = (fn) => (...a) => {
  const p = file.then(() => fn(...a));
  file = p.catch(() => {});
  return p;
};

const dans = (dossier, f) => {
  const r = path.relative(dossier, f);
  return !r || (r !== '..' && !r.startsWith('..' + path.sep) && !path.isAbsolute(r));
};
const dossiers = () => [etat.dossier, ...etat.suivis].filter(Boolean); // sur téléphone, le premier est à choisir
function jeu(id) {
  const j = Object.hasOwn(etat.jeux, id) ? etat.jeux[id] : null;
  if (!j) throw new Error("Ce jeu n'est plus dans la galerie.");
  return j;
}

/* ------------------------------------ Lecture ------------------------------------ */
function lireEmulateur(dossier) {
  try {
    const b = JSON.parse(fs.readFileSync(path.join(dossier, 'bibliotheque.json'), 'utf8'));
    return b.jeux || {};
  } catch {
    return null;
  }
}
const date = (f) => (fs.statSync(f, { throwIfNoEntry: false }) || { mtimeMs: 0 }).mtimeMs;
// Ce que les émulateurs savent d'un jeu : { temps, joue, image }. Virtual GBA / NDS le range par empreinte,
// les autres ont leurs propres numéros : le jeu s'y retrouve par son fichier.
function suiviEmulateurs() {
  const [portables, ...autres] = emulateurs.map((d) => [d, lireEmulateur(d)]);
  const parFichier = new Map(autres.flatMap(([d, e]) => (e ? Object.values(e).map((j) => [j.fichier, { ...j, image: j.image ? path.join(d, 'images', path.basename(j.image)) : '' }]) : [])));
  return (j) => (J.portable(j.console)
    ? { ...(portables[1] && Object.hasOwn(portables[1], j.id) ? portables[1][j.id] : {}), image: path.join(portables[0], 'parties', j.id, 'pochette.png') }
    : parFichier.get(j.fichier) || {});
}

function lister() {
  const suivi = suiviEmulateurs();
  const jeux = Object.values(etat.jeux).filter((j) => fs.existsSync(j.fichier)).map((j) => {
    const joue = suivi(j);
    const choisie = date(path.join(base, 'images', j.id));
    return { ...j, octets: j.ext === 'dossier' ? j.taille : j.octets, image: choisie || (joue.image ? date(joue.image) : 0), imageChoisie: choisie > 0, temps: joue.temps || 0, joue: joue.joue || 0, range: !!etat.dossier && dans(etat.dossier, j.fichier), seul: !dossiers().some((d) => dans(d, j.fichier)) };
  });
  return {
    jeux, dossier: etat.dossier, suivis: etat.suivis,
    installes: Object.fromEntries(Object.entries(etat.installes).filter(([, id]) => jeux.some((j) => j.id === id))),
  };
}

function mime(b) {
  if (b.toString('latin1', 1, 4) === 'PNG') return 'image/png';
  if (b[0] === 0xff && b[1] === 0xd8) return 'image/jpeg';
  if (b.toString('latin1', 0, 3) === 'GIF') return 'image/gif';
  if (b.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}
const enUrl = (b) => (mime(b) ? `data:${mime(b)};base64,${b.toString('base64')}` : '');
function image(id) {
  for (const f of [path.join(base, 'images', id), suiviEmulateurs()(jeu(id)).image]) {
    if (!f || !fs.existsSync(f)) continue;
    const url = enUrl(fs.readFileSync(f));
    if (url) return url;
  }
  return '';
}
function mettreImage(id, octets) {
  jeu(id);
  const f = path.join(base, 'images', id);
  if (!octets) fs.rmSync(f, { force: true });
  else if (mime(octets)) fs.writeFileSync(f, octets);
}

/* ----------------------------------- Rangement ----------------------------------- */
function poidsDuDossier(d) {
  return fs.readdirSync(d, { withFileTypes: true }).reduce((n, f) => n + (f.isDirectory() ? poidsDuDossier(path.join(d, f.name)) : fs.statSync(path.join(d, f.name)).size), 0);
}
function inscrire(fichier, plus) {
  const s = fs.statSync(fichier);
  const r = J.reconnaitre(fichier);
  if (r.ext === 'dossier') r.taille = poidsDuDossier(J.emplacement({ ...r, fichier }));
  const ancien = etat.jeux[r.id];
  if (ancien && ancien.fichier !== fichier && fs.existsSync(ancien.fichier)) return { id: r.id, deja: true };
  etat.jeux[r.id] = { ajoute: Date.now(), favori: false, ...ancien, ...r, titre: (ancien && ancien.titre) || r.titre, ...plus, fichier, date: s.mtimeMs, octets: s.size };
  return { id: r.id, deja: !!ancien };
}

// Un fichier illisible n'est pas relu à chaque ouverture, sauf s'il change
const illisibles = new Map();
const actualiser = aSonTour(async () => {
  try {
    if (etat.dossier) fs.mkdirSync(etat.dossier, { recursive: true });
  } catch {
    throw new Error("Le dossier de ta galerie n'est plus accessible. Choisis-le à nouveau dans les réglages.");
  }
  const connus = new Map(Object.values(etat.jeux).map((j) => [j.fichier, j]));
  let vus = 0;
  let nouveaux = 0;
  for (const f of dossiers().flatMap((d) => J.chercher(d))) {
    const s = fs.statSync(f, { throwIfNoEntry: false });
    if (!s) continue;
    const j = connus.get(f);
    if ((j && j.date === s.mtimeMs && j.octets === s.size) || illisibles.get(f) === s.mtimeMs) continue;
    try {
      if (!inscrire(f).deja) nouveaux++;
    } catch {
      illisibles.set(f, s.mtimeMs);
    }
    if (++vus % 10 === 0) await new Promise(setImmediate); // la fenêtre reste fluide
  }
  if (vus) garder();
  return nouveaux;
});

const nomDeFichier = (nom) => nom.replace(/[\\/:*?"<>|\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').replace(/[. ]+$/, '').trim().slice(0, 120) || 'Jeu';
function placeLibre(console_, nom, ext) {
  if (!etat.dossier) throw new Error('Choisis d’abord où ranger tes jeux.');
  const d = path.join(etat.dossier, RANGEMENT[console_]);
  fs.mkdirSync(d, { recursive: true });
  let f = path.join(d, `${nom}.${ext}`);
  for (let n = 2; fs.existsSync(f); n++) f = path.join(d, `${nom} (${n}).${ext}`);
  return f;
}

// Copie les jeux donnés (fichiers ou dossiers) dans la galerie, chacun dans le dossier de sa console
const ajouter = aSonTour(async (chemins) => {
  const bilan = { ajoutes: 0, deja: 0, erreurs: [] };
  const fichiers = chemins.flatMap((c) => (fs.statSync(c).isDirectory() ? J.chercher(c) : [c]));
  for (const f of fichiers) {
    try {
      const r = J.reconnaitre(f);
      const ancien = etat.jeux[r.id];
      if (ancien && fs.existsSync(ancien.fichier)) {
        bilan.deja++;
        continue;
      }
      let vers = f;
      const portable = J.portable(r.console);
      if (portable && !dans(etat.dossier, f)) {
        vers = placeLibre(r.console, nomDeFichier(path.basename(f, path.extname(f))), C.extension(f));
        try {
          await fs.promises.copyFile(f, vers);
        } catch (e) {
          fs.rmSync(vers, { force: true });
          throw new Error(e.code === 'ENOSPC' ? "il n'y a plus assez de place sur le disque." : 'la copie a échoué.');
        }
      }
      inscrire(vers, portable ? {} : { surPlace: true });
      bilan.ajoutes++;
    } catch (e) {
      bilan.erreurs.push(`${path.basename(f)} : ${e.message}`);
    }
  }
  garder();
  return bilan;
});

// Range un jeu téléchargé (fichier provisoire, sans extension)
const installer = aSonTour(async (provisoire, fiche, octetsImage) => {
  const r = J.reconnaitre(provisoire);
  let id = r.id;
  if (etat.jeux[id] && fs.existsSync(etat.jeux[id].fichier)) fs.rmSync(provisoire, { force: true });
  else {
    const vers = placeLibre(r.console, nomDeFichier(fiche.titre), C.extension(provisoire));
    try {
      await fs.promises.copyFile(provisoire, vers);
    } catch (e) {
      fs.rmSync(vers, { force: true });
      throw new Error(e.code === 'ENOSPC' ? "Il n'y a plus assez de place sur le disque." : "Le jeu n'a pas pu être rangé dans ta galerie.");
    }
    fs.rmSync(provisoire, { force: true });
    id = inscrire(vers).id;
    etat.jeux[id].titre = fiche.titre;
  }
  Object.assign(etat.jeux[id], { auteur: fiche.auteur, licence: fiche.licence, source: fiche.source, description: fiche.description });
  if (octetsImage && !fs.existsSync(path.join(base, 'images', id))) mettreImage(id, octetsImage);
  etat.installes[fiche.cle] = id;
  garder();
  return id;
});

const modifier = (id, { titre, favori }) => {
  const j = jeu(id);
  if (typeof titre === 'string' && titre.trim()) j.titre = titre.trim().slice(0, 120);
  if (typeof favori === 'boolean') j.favori = favori;
  garder();
};

// Un jeu ajouté à sa place quitte la galerie, son fichier reste
function retirer(id) {
  jeu(id);
  delete etat.jeux[id];
  garder();
}

function verifierDossier(d) {
  if (path.parse(d).root === d) throw new Error('Choisis un dossier, pas un disque entier.');
  return d;
}
function suivre(d) {
  verifierDossier(d);
  if (!dossiers().some((x) => dans(x, d))) etat.suivis.push(d);
  garder();
}
// Les fichiers restent où ils sont : seules leurs fiches quittent la galerie
function neplusSuivre(d) {
  etat.suivis = etat.suivis.filter((x) => x !== d);
  const lus = dossiers();
  for (const j of Object.values(etat.jeux)) if (!j.surPlace && !lus.some((x) => dans(x, j.fichier))) delete etat.jeux[j.id];
  garder();
}
function changerDossier(d) {
  verifierDossier(d);
  const ancien = etat.dossier;
  if (d === ancien) return;
  etat.dossier = d;
  etat.suivis = etat.suivis.filter((x) => !dans(d, x));
  if (ancien && !dans(d, ancien) && !etat.suivis.some((x) => dans(x, ancien))) etat.suivis.push(ancien); // ses jeux restent visibles
  garder();
}

module.exports = { init, lister, jeu, image, enUrl, mettreImage, actualiser, ajouter, installer, modifier, retirer, suivre, neplusSuivre, changerDossier };
