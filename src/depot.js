// Bibliothèque en ligne : les Releases du dépôt GitHub DEPOT, une Release par jeu.
//   titre de la Release = titre du jeu ; fichiers joints = la ROM, et des images si on veut
//   texte de la Release = lignes « Auteur : », « Licence : », « Source : », puis la description
// Seuls les jeux libres, ou dont l'auteur autorise la redistribution, y ont leur place :
// un jeu sans auteur, licence reconnue et page d'origine n'est pas proposé.
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const C = require('./cartouches');

const DEPOT = 'Hiryonn/ROM-Library-Jeux';
const MO = 1024 * 1024;
const TAILLE_MAX = 600 * MO;
const IMAGES = ['png', 'jpg', 'jpeg', 'webp', 'gif'];
const LICENCES = /^(mit|x11|isc|0bsd|bsd|[al]?gpl|gnu|mpl|mozilla|apache|zlib|unlicense|wtfpl|artistic|eupl|cc0|cc[ -]by|creative commons|domaine public|public domain|autorisation|autoris[ée])(?![a-zà-ÿ])/i;

const extension = (nom) => C.extension(String(nom || ''));
const lien = (texte) => (/https:\/\/[^\s<>()[\]"']+/i.exec(texte || '') || [''])[0];

function lireTexte(texte) {
  const infos = {};
  const reste = [];
  for (const ligne of String(texte || '').replace(/\r/g, '').split('\n')) {
    const m = /^[\s*_>-]*(auteur|licence|license|source)[\s*_]*:[\s*_]*(.*?)[\s*_]*$/i.exec(ligne);
    const cle = m && m[1].toLowerCase().replace('license', 'licence');
    if (m && !infos[cle]) infos[cle] = m[2];
    else reste.push(ligne);
  }
  return { ...infos, description: reste.join('\n').trim() };
}

function lireRelease(r) {
  const titre = String(r.name || r.tag_name || '').trim();
  const t = lireTexte(r.body);
  const prefixe = `https://github.com/${DEPOT}/releases/download/`;
  const joints = (r.assets || []).filter((a) => a.state !== 'starter' && String(a.browser_download_url).startsWith(prefixe));
  const rom = joints.find((a) => C.ACCEPTES.includes(extension(a.name)));
  const images = joints.filter((a) => IMAGES.includes(extension(a.name)));
  images.sort((a, b) => /^(pochette|cover)/i.test(b.name) - /^(pochette|cover)/i.test(a.name));
  const manque = [];
  if (!rom) manque.push('fichier du jeu');
  if (!t.auteur) manque.push('auteur');
  if (!t.licence) manque.push('licence');
  else if (!LICENCES.test(t.licence)) manque.push('licence libre reconnue');
  if (!lien(t.source)) manque.push('page d’origine (Source)');
  if (rom && rom.size > TAILLE_MAX) manque.push('fichier de moins de 600 Mo');
  if (manque.length) return { titre, manque };
  const ext = extension(rom.name);
  // Dans un .zip, la console ne se voit pas : elle peut être donnée dans le nom du fichier
  const console_ = C.CONSOLES[ext] || (/\b(gbc|gba|gb|nds|ds)\b/i.exec(rom.name.replace(/[_.-]/g, ' ')) || [''])[0].toLowerCase().replace('nds', 'ds');
  return {
    cle: r.tag_name, titre, auteur: t.auteur, licence: t.licence, source: lien(t.source), description: t.description,
    console: console_ || null, taille: rom.size, url: rom.browser_download_url, ext,
    sha256: /^sha256:[0-9a-f]{64}$/.test(rom.digest || '') ? rom.digest.slice(7) : null,
    images: images.map((a) => a.browser_download_url), date: Date.parse(r.published_at) || 0,
  };
}

function lireReleases(liste) {
  const lues = liste.filter((r) => !r.draft && !r.prerelease).map(lireRelease);
  return { jeux: lues.filter((j) => !j.manque), ignores: lues.filter((j) => j.manque) };
}

async function charger(fetch) {
  const tout = [];
  for (let page = 1; page <= 10; page++) {
    let r;
    try {
      r = await fetch(`https://api.github.com/repos/${DEPOT}/releases?per_page=100&page=${page}`, { headers: { Accept: 'application/vnd.github+json' } });
    } catch {
      throw new Error('Impossible de joindre GitHub. Vérifie ta connexion à internet.');
    }
    if (r.status === 404) throw new Error("La bibliothèque en ligne n'est pas encore ouverte.");
    if (r.status === 403 || r.status === 429) throw new Error('GitHub limite les demandes pour le moment. Réessaie dans une heure.');
    if (!r.ok) throw new Error(`GitHub a répondu par une erreur (${r.status}).`);
    const liste = await r.json();
    tout.push(...liste);
    if (liste.length < 100) break;
  }
  return lireReleases(tout);
}

// Les jeux du commerce ont un code de jeu et un code d'éditeur officiels, que gardent aussi leurs versions
// modifiées. Contrôle partiel, en plus de la licence demandée à chaque jeu : un jeu GB n'a pas de code, et
// beaucoup de jeux GBA libres en inventent un, donc seuls ceux au code d'éditeur de Nintendo (01) sont écartés.
function officiel(fichier) {
  const jeu = C.ouvrir(fichier);
  const texte = (debut, n) => jeu.lire(debut, n).toString('latin1');
  if (jeu.ext === 'nds') return /^[A-Z0-9]{4}(?!00)[A-Z0-9]{2}$/.test(texte(0x0c, 6));
  if (jeu.ext === 'gba') return /^[ABCFKPRUV][A-Z0-9]{2}[EFPJDSI]$/.test(texte(0xac, 4)) && texte(0xb0, 2) === '01';
  return /^(POKEMON|PM_|ZELDA|SUPER ?MARIO|MARIO|WARIO|KIRBY|METROID|DONKEY ?KONG|TETRIS)/.test(texte(0x134, 15));
}

// Télécharge le jeu dans « vers » et le contrôle ; en cas d'échec, il n'en reste rien
async function telecharger(fetch, jeu, vers, { signal, progression = () => {} } = {}) {
  const sortie = await fs.promises.open(vers, 'w');
  let fini = false;
  try {
    const r = await fetch(jeu.url, { signal });
    if (!r.ok) throw new Error(`Le téléchargement a échoué (erreur ${r.status}).`);
    const h = crypto.createHash('sha256');
    let recu = 0;
    for await (const bloc of r.body) {
      recu += bloc.length;
      if (recu > jeu.taille) throw new Error('Le fichier reçu ne correspond pas à celui du dépôt.');
      h.update(bloc);
      await sortie.writeFile(bloc);
      progression(recu / jeu.taille);
    }
    if (recu !== jeu.taille || (jeu.sha256 && h.digest('hex') !== jeu.sha256)) throw new Error('Le téléchargement est incomplet ou abîmé. Réessaie.');
    await sortie.close();
    fini = true;
    if (officiel(vers)) throw new Error("Ce jeu porte le code d'un jeu du commerce : la bibliothèque en ligne ne propose que des jeux libres.");
  } catch (e) {
    if (!fini) await sortie.close();
    fs.rmSync(vers, { force: true });
    throw signal && signal.aborted ? new Error('Installation annulée.') : e;
  }
}

// Page GitHub « nouvelle Release » déjà remplie : il reste à y joindre le jeu
function pageAjout({ titre, auteur, licence, source, description }) {
  const propre = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const tag = propre(titre).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'jeu';
  const corps = `Auteur : ${propre(auteur)}\nLicence : ${propre(licence)}\nSource : ${propre(source)}\n\n${String(description || '').trim()}`;
  return `https://github.com/${DEPOT}/releases/new?${new URLSearchParams({ tag, title: propre(titre), body: corps })}`;
}

module.exports = { DEPOT, charger, lireReleases, telecharger, officiel, pageAjout };
