'use strict';
(() => {
/* global EdnidUI, EdnidWhatsNew */
const { api } = window;
const { $, esc, toast, confirmer, quand } = window.Outils;
const vue = $('#vue');
const CONSOLES = { gb: 'Game Boy', gbc: 'Game Boy Color', gba: 'Game Boy Advance', ds: 'Nintendo DS', '3ds': 'Nintendo 3DS', gc: 'GameCube', wii: 'Wii', wiiu: 'Wii U' };
const COURTS = { gb: 'GB', gbc: 'GBC', gba: 'GBA', ds: 'DS', '3ds': '3DS', gc: 'GameCube', wii: 'Wii', wiiu: 'Wii U' };
const TEINTES = { gb: ['#7f8c4a', '#3f4a22'], gbc: ['#2fb5a5', '#175c74'], gba: ['#6b5be0', '#2f2a78'], ds: ['#8a94a8', '#3d4456'], '3ds': ['#d8485a', '#6d1a2b'], gc: ['#7a68c9', '#3a2c74'], wii: ['#7fb4cf', '#3b6680'], wiiu: ['#2f9ad0', '#14466b'] };
const PORTABLES = ['gb', 'gbc', 'gba', 'ds']; // images en gros pixels, et jeux copiés dans la galerie
const LICENCES = ['MIT', 'GPL-3.0', 'GPL-2.0', 'Apache-2.0', 'MPL-2.0', 'BSD', 'Zlib', 'CC0', 'CC BY', 'CC BY-SA', 'CC BY-NC-SA', 'Domaine public', 'Autorisation de l’auteur'];
const LECTURE = '<span class="lecture"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg></span>';
const POINTS = '<svg class="i" viewBox="0 0 24 24"><g fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></g></svg>';
const COEUR = '<svg viewBox="0 0 24 24"><path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z"/></svg>';
const TELEPHONE = document.documentElement.classList.contains('android');
const S = { page: 'galerie', filtre: 'tous', tri: localStorage.getItem('tri') || 'console', recherche: '', galerie: null, depot: '', enLigne: null, erreur: '', installation: { cle: null, part: 0, attente: [] } };

// Sur téléphone, un dossier choisi a pour chemin /documents/<numéro>/<nom>/…
const chemin = (p) => p.replace(/^\/documents\/\d+\//, '');
const sansAccents = (t) => String(t || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const poids = (o) => (o >= 1e9 ? `${(o / 1024 ** 3).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Go` : o < 1024 * 1024 ? `${Math.max(1, Math.round(o / 1024))} Ko` : `${(o / 1024 / 1024).toLocaleString('fr-FR', { maximumFractionDigits: o < 10485760 ? 1 : 0 })} Mo`);
const nombre = (n, un, plusieurs) => `${n.toLocaleString('fr-FR')} ${n > 1 ? plusieurs : un}`;
function duree(s) {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h} h ${String(m).padStart(2, '0')}` : m ? `${m} min` : 'moins d’une minute';
}
async function tenter(promesse) {
  try {
    return await promesse;
  } catch (e) {
    toast(e.message, true);
    return null;
  }
}
const modale = (html, large) => { $('#modale').innerHTML = `<div class="voile"><div class="boite ${large ? 'large' : ''}" role="dialog" aria-modal="true">${html}</div></div>`; };
const fermerModale = () => { $('#modale').innerHTML = ''; };
function majGalerie(g) {
  if (!g) return;
  S.galerie = g;
  afficher();
}
const correspond = (j) => {
  const q = sansAccents(S.recherche);
  return (S.filtre === 'tous' || (S.filtre === 'favoris' ? j.favori : j.console === S.filtre)) && (!q || sansAccents(`${j.titre} ${j.auteur || ''}`).includes(q));
};
function filtres(jeux, favoris) {
  const liste = ['tous', ...(favoris && jeux.some((j) => j.favori) ? ['favoris'] : []), ...Object.keys(CONSOLES).filter((c) => jeux.some((j) => j.console === c))];
  if (!liste.includes(S.filtre)) S.filtre = 'tous';
  if (liste.length < 3) return '<div class="filtres"></div>';
  const n = { tous: jeux.length, favoris: jeux.filter((j) => j.favori).length };
  return `<div class="filtres">${liste.map((c) => `<button class="puce ${S.filtre === c ? 'active' : ''}" data-filtre="${c}">${{ tous: 'Tous', favoris: 'Favoris' }[c] || CONSOLES[c]} <span>${n[c] ?? jeux.filter((j) => j.console === c).length}</span></button>`).join('')}</div>`;
}

/* ------------------------------------------ Ma galerie ------------------------------------------ */
const images = new Map(); // id -> { date, url }
const fond = (c) => { const [a, b] = TEINTES[c] || TEINTES.ds; return `--a:${a};--b:${b}`; };
const lisse = (j) => (PORTABLES.includes(j.console) ? '' : ' lisse');
const cartouche = (j) => `<span class="cartouche">${j.icone ? '<canvas class="icone-ds" width="32" height="32"></canvas>' : `<b>${esc(j.titre.slice(0, 1).toUpperCase())}</b>`}</span>${COURTS[j.console] ? `<span class="badge">${COURTS[j.console]}</span>` : ''}`;

function carte(j) {
  return `<article class="carte" data-id="${j.id}">
    <button class="pochette${lisse(j)}" data-jouer="${j.id}" style="${fond(j.console)}" title="Jouer" aria-label="Jouer à ${esc(j.titre)}">${cartouche(j)}${LECTURE}</button>
    <button class="coeur ${j.favori ? 'oui' : ''}" data-favori="${j.id}" title="${j.favori ? 'Enlever des favoris' : 'Mettre en favori'}" aria-pressed="${j.favori}">${COEUR}</button>
    <div class="carte-bas"><div class="carte-texte"><div class="carte-titre" title="${esc(j.titre)}">${esc(j.titre)}</div><div class="carte-info">${poids(j.octets)}${j.temps ? ` · ${duree(j.temps)} de jeu` : ''}</div></div><button class="icon-btn" data-fiche="${j.id}" title="Fiche et options" aria-label="Fiche et options de ${esc(j.titre)}">${POINTS}</button></div>
  </article>`;
}
const bandeauEmulateur = () => {
  const { dossier } = S.galerie;
  if (!TELEPHONE || localStorage.getItem('relie') === dossier) return '';
  return `<section class="panel relier"><div><b>Relie ta galerie à Virtual GBA / NDS</b><p>Facultatif : tes jeux s'ouvrent déjà d'ici. Relié, l'émulateur les lit sans en faire une copie. Touche « + », puis « Choisir un dossier », et prends le même dossier : <code>${esc(chemin(dossier))}</code>. À faire une seule fois : tes prochains jeux y apparaîtront tout seuls.</p></div>
      <div class="boutons" style="flex:none"><button class="btn" data-action="relie">C'est fait</button><button class="btn primary" data-action="emulateur">Ouvrir l'émulateur</button></div></section>`;
};
const parNom = (a, b) => a.titre.localeCompare(b.titre, 'fr', { numeric: true });
const TRIS = {
  console: ['Par console', parNom],
  nom: ['Par nom', parNom],
  ajout: ['Ajoutés récemment', (a, b) => b.ajoute - a.ajoute],
  joue: ['Joués récemment', (a, b) => b.joue - a.joue || a.titre.localeCompare(b.titre, 'fr')],
  poids: ['Les plus lourds', (a, b) => b.octets - a.octets],
};
// Une rubrique par console, sauf quand il n'y en a qu'une à montrer
function grille(liste, faireCarte, parConsole) {
  const cartes = (l) => `<div class="grille">${l.map(faireCarte).join('')}</div>`;
  const rubriques = [...Object.keys(CONSOLES), null].map((c) => [c, liste.filter((j) => (CONSOLES[j.console] ? j.console : null) === c)]).filter(([, l]) => l.length);
  if (!parConsole || rubriques.length < 2) return cartes(liste);
  return rubriques.map(([c, l]) => `<section class="rubrique"><h2 class="section-title">${CONSOLES[c] || 'Autres'} <span class="dim">${l.length}</span></h2>${cartes(l)}</section>`).join('');
}
function vueGalerie() {
  const { jeux, dossier } = S.galerie;
  if (!dossier) {
    vue.innerHTML = `<div class="page vide"><h1>Où ranger tes jeux ?</h1>
      <p>Choisis un dossier de ton téléphone, ou crée-en un (par exemple « ROM Library » dans Documents), puis touche « Utiliser ce dossier ». Tes jeux y seront rangés par console, et l'émulateur pourra lire le même dossier.</p>
      <div class="vide-boutons"><button class="btn primary" data-action="changer-dossier">Choisir le dossier</button><button class="btn" data-go="enligne">Voir les jeux à installer</button></div></div>`;
    return;
  }
  if (!jeux.length) {
    vue.innerHTML = `<div class="page vide"><h1>Ta galerie est vide</h1>
      <p>${TELEPHONE ? 'Ajoute les copies de tes cartouches (<b>.gb</b>, <b>.gbc</b>, <b>.gba</b>, <b>.nds</b> ou <b>.zip</b>) : elles sont rangées par console dans un seul dossier.' : 'Ajoute ou glisse ici les copies de tes jeux Game Boy, Game Boy Advance, DS, 3DS, GameCube, Wii et Wii U, puis clique sur un jeu pour y jouer. Les plus gros (3DS, GameCube, Wii et Wii U) restent à leur place, les autres sont rangés par console.'}</p>
      <div class="vide-boutons"><button class="btn primary" data-action="ajouter">Ajouter mes jeux</button><button class="btn" data-action="suivre">Suivre un dossier</button><button class="btn" data-go="enligne">Voir les jeux à installer</button></div></div>`;
    return;
  }
  if (!TRIS[S.tri]) S.tri = 'console';
  const liste = jeux.filter(correspond).sort(TRIS[S.tri][1]);
  vue.innerHTML = `<div class="page">${bandeauEmulateur()}
    <div class="outils">${filtres(jeux, true)}<select class="select" id="tri" aria-label="Trier">${Object.entries(TRIS).map(([k, [nom]]) => `<option value="${k}" ${S.tri === k ? 'selected' : ''}>${nom}</option>`).join('')}</select></div>
    ${liste.length ? grille(liste, carte, S.tri === 'console') : '<p class="muted">Aucun jeu ne correspond à ta recherche.</p>'}</div>`;
  habiller(vue);
}
// Images des jeux et icônes DS, chargées quand la carte approche de l'écran
const guetteur = new IntersectionObserver((vues) => {
  for (const v of vues) if (v.isIntersecting) { guetteur.unobserve(v.target); decorer(v.target); }
}, { rootMargin: '400px' });
async function decorer(el) {
  const j = S.galerie.jeux.find((x) => x.id === el.dataset.id);
  if (!j) return;
  const c = el.querySelector('.icone-ds');
  if (c) c.getContext('2d').putImageData(new ImageData(Uint8ClampedArray.from(atob(j.icone), (x) => x.charCodeAt(0)), 32, 32), 0, 0);
  if (!j.image) return;
  let p = images.get(j.id);
  if (!p || p.date !== j.image) {
    p = { date: j.image, url: await api.image(j.id).catch(() => '') };
    images.set(j.id, p);
  }
  if (p.url && el.isConnected) poserImage(el.querySelector('.pochette'), p.url);
}
// La page peut refuser une image selon la façon dont GitHub l'envoie : le logiciel la lit alors lui-même
const secours = new Map();
function avecSecours(img, url) {
  img.onerror = async () => {
    img.onerror = null;
    if (!secours.has(url)) secours.set(url, api.imageEnLigne(url).catch(() => ''));
    const lue = await secours.get(url);
    if (lue) img.src = lue;
  };
  if (secours.has(url)) img.onerror();
  else img.src = url;
}
function poserImage(pochette, url, classe = '') {
  const img = new Image();
  img.alt = '';
  img.className = classe;
  img.onload = () => pochette.querySelector('.cartouche').after(img);
  if (classe) avecSecours(img, url);
  else img.src = url;
}
function habiller(dans) {
  guetteur.disconnect();
  for (const el of dans.querySelectorAll('[data-id]')) guetteur.observe(el);
}

function fiche(id) {
  const j = S.galerie.jeux.find((x) => x.id === id);
  if (!j) return fermerModale();
  modale(`<div class="fiche" data-id="${id}"><div><div class="pochette${lisse(j)}" style="${fond(j.console)}">${cartouche(j)}</div>
    <div class="liste-options">
      <button data-option="favori">${j.favori ? 'Enlever des favoris' : 'Mettre en favori'}</button>
      <button data-option="renommer">Changer le nom</button>
      <button data-option="image">Choisir une image</button>
      ${j.imageChoisie ? '<button data-option="sans-image">Enlever cette image</button>' : ''}
      ${TELEPHONE ? '' : '<button data-option="montrer">Ouvrir l’emplacement du fichier</button>'}
      ${j.seul && !TELEPHONE ? '<button data-option="retirer">Enlever de la galerie</button>' : ''}
      ${TELEPHONE && !j.range ? '' : `<button data-option="corbeille" class="danger">${TELEPHONE ? 'Supprimer du téléphone' : 'Mettre à la corbeille'}</button>`}
    </div></div>
    <div><h2>${esc(j.titre)}</h2>
      ${j.description ? `<p class="description">${esc(j.description)}</p>` : ''}
      <dl class="infos"><dt>Console</dt><dd>${CONSOLES[j.console]}</dd><dt>Taille</dt><dd>${poids(j.octets)}</dd>
      ${j.auteur ? `<dt>Auteur</dt><dd>${esc(j.auteur)}</dd><dt>Licence</dt><dd>${esc(j.licence)}</dd>` : ''}
      ${j.joue ? `<dt>Temps de jeu</dt><dd>${duree(j.temps)}</dd><dt>Joué</dt><dd>${quand(j.joue)}</dd>` : ''}
      <dt>Ajouté</dt><dd>${quand(j.ajoute)}</dd><dt>Fichier</dt><dd>${esc(chemin(j.fichier))}</dd></dl>
      <div class="choix"><button class="btn primary" data-jouer="${id}">Jouer</button>${j.source ? `<button class="btn" data-lien="${esc(j.source)}">Page du jeu</button>` : ''}<button class="btn" data-action="fermer">Fermer</button></div>
    </div></div>`, true);
  decorer($('#modale .fiche'));
}
function choisirImage() {
  return new Promise((oui) => {
    const i = document.createElement('input');
    i.type = 'file';
    i.accept = 'image/*';
    i.onchange = async () => {
      try {
        const b = await createImageBitmap(i.files[0]);
        const k = Math.min(1, 600 / Math.max(b.width, b.height));
        const c = document.createElement('canvas');
        [c.width, c.height] = [Math.round(b.width * k), Math.round(b.height * k)];
        c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
        oui(c.toDataURL('image/png'));
      } catch {
        toast('Cette image ne peut pas être lue.', true);
        oui(null);
      }
    };
    i.oncancel = () => oui(null);
    i.click();
  });
}
async function option(id, quoi) {
  const j = S.galerie.jeux.find((x) => x.id === id);
  if (!j) return fermerModale();
  if (quoi === 'montrer') return tenter(api.montrer(id));
  if (quoi === 'retirer') {
    fermerModale();
    majGalerie(await tenter(api.retirer(id)));
    return toast('Jeu enlevé. Son fichier est resté à sa place.');
  }
  if (quoi === 'renommer') {
    modale(`<h2>Changer le nom</h2><form id="formNom" data-id="${id}"><input class="input" name="titre" value="${esc(j.titre)}" maxlength="120" aria-label="Nom du jeu"><div class="choix"><button class="btn primary">Enregistrer</button><button type="button" class="btn" data-fiche="${id}">Annuler</button></div></form>`);
    $('#formNom input').select();
    return;
  }
  if (quoi === 'corbeille') {
    const [question, oui] = TELEPHONE ? ['Supprimer ce jeu du téléphone ?', 'Supprimer'] : ['Mettre ce jeu à la corbeille ?', 'Mettre à la corbeille'];
    if (!(await confirmer(question, `« ${j.titre} » quitte ta galerie. Tes sauvegardes dans l'émulateur sont gardées.`, oui))) return;
    majGalerie(await tenter(api.corbeille(id)));
    return;
  }
  if (quoi === 'favori') majGalerie(await tenter(api.modifier(id, { favori: !j.favori })));
  if (quoi === 'image') {
    const url = await choisirImage();
    if (url) majGalerie(await tenter(api.choisirImage(id, url)));
  }
  if (quoi === 'sans-image') majGalerie(await tenter(api.choisirImage(id, null)));
  fiche(id);
}

/* ------------------------------------------ Jouer ------------------------------------------ */
let lancement = false;
async function jouer(id) {
  const j = S.galerie.jeux.find((x) => x.id === id);
  if (!j || lancement) return;
  lancement = true;
  const r = await tenter(api.jouer(id));
  setTimeout(() => { lancement = false; }, 1500); // un double-clic n'ouvre pas deux fois
  if (!r) return;
  if (!r.ouvert) {
    modale(r.sorti
      ? `<h2>Il te faut ${esc(r.nom)}</h2><p>C'est l'émulateur Ednid des jeux ${esc(CONSOLES[j.console])}. Installe-le depuis Ednid Factory, puis relance « ${esc(j.titre)} » d'ici.</p><div class="choix"><button class="btn primary" data-boutique="${r.id}">Voir dans la Boutique</button><button class="btn" data-action="fermer">Fermer</button></div>`
      : `<h2>${esc(r.nom)} arrive bientôt</h2><p>C'est l'émulateur Ednid des jeux ${esc(CONSOLES[j.console])}. Il n'est pas encore dans la Boutique : « ${esc(j.titre)} » pourra s'ouvrir dès sa sortie.</p><div class="choix"><button class="btn primary" data-action="fermer">D'accord</button></div>`);
    return;
  }
  fermerModale();
  toast(`${j.titre} s'ouvre dans ${r.nom}`, false, 4000);
  if (TELEPHONE) return;
  setTimeout(async () => {
    if (await api.enAttente(r.id).catch(() => false)) toast(`${r.nom} n'a pas encore pris le jeu. S'il est ouvert, mets-le à jour depuis Ednid Factory puis réessaie.`, true);
  }, 25000);
}

/* ---------------------------------------- Jeux à installer ---------------------------------------- */
function boutonInstaller(j) {
  const { cle, part, attente } = S.installation;
  if (cle === j.cle) return `<button class="btn installer" data-annuler="${esc(j.cle)}" title="Annuler"><span class="avance" style="width:${Math.round(part * 100)}%"></span><span class="texte">${Math.round(part * 100)} %</span></button>`;
  if (attente.includes(j.cle)) return `<button class="btn installer" data-annuler="${esc(j.cle)}" title="Annuler"><span class="texte">En attente</span></button>`;
  const id = S.galerie.installes[j.cle];
  if (id) return `<button class="btn installer" data-jouer="${id}"><span class="texte">Jouer</span></button>`;
  return `<button class="btn primary installer" data-installer="${esc(j.cle)}"><span class="texte">Installer</span></button>`;
}
function carteEnLigne(j) {
  return `<article class="carte" data-cle="${esc(j.cle)}"><button class="pochette" data-detail="${esc(j.cle)}" style="${fond(j.console)}" aria-label="Fiche de ${esc(j.titre)}">${cartouche(j)}</button>
    <div class="carte-bas"><div class="carte-texte"><div class="carte-titre" title="${esc(j.titre)}">${esc(j.titre)}</div><div class="carte-info">${esc(j.auteur)} · ${poids(j.taille)}</div></div></div>
    <div class="place-installer">${boutonInstaller(j)}</div></article>`;
}
const jeuEnLigne = (cle) => S.enLigne && S.enLigne.jeux.find((j) => j.cle === cle);
function vueEnLigne() {
  if (!S.enLigne) {
    vue.innerHTML = S.erreur
      ? `<div class="page vide"><h1>Bibliothèque indisponible</h1><p>${esc(S.erreur)}</p><div class="vide-boutons"><button class="btn primary" data-action="recharger">Réessayer</button></div></div>`
      : '<div class="page vide"><p>Chargement des jeux…</p></div>';
    return;
  }
  const { jeux } = S.enLigne;
  if (!jeux.length) {
    vue.innerHTML = '<div class="page vide"><h1>Aucun jeu pour l’instant</h1><p>Les jeux libres ajoutés à la bibliothèque apparaîtront ici, prêts à installer.</p><div class="vide-boutons"><button class="btn" data-action="recharger">Actualiser</button></div></div>';
    return;
  }
  const liste = jeux.filter(correspond).sort(parNom);
  vue.innerHTML = `<div class="page"><h1 class="page-title">Jeux à installer</h1><p class="page-sub">Des jeux libres, ou partagés avec l'accord de leur auteur.</p>
    <div class="outils">${filtres(jeux, false)}<button class="btn" data-action="recharger">Actualiser</button></div>
    ${liste.length ? grille(liste, carteEnLigne, true) : '<p class="muted">Aucun jeu ne correspond à ta recherche.</p>'}</div>`;
  for (const el of vue.querySelectorAll('[data-cle]')) {
    const j = jeuEnLigne(el.dataset.cle);
    if (j.images[0]) poserImage(el.querySelector('.pochette'), j.images[0], 'distante');
  }
}
function detail(cle) {
  const j = jeuEnLigne(cle);
  if (!j) return;
  modale(`<div class="fiche" data-cle="${esc(cle)}"><div><div class="pochette" style="${fond(j.console)}">${cartouche(j)}</div><div class="place-installer">${boutonInstaller(j)}</div></div>
    <div><h2>${esc(j.titre)}</h2><p class="description">${esc(j.description) || '<span class="muted">Pas de description.</span>'}</p>
      <dl class="infos">${j.console ? `<dt>Console</dt><dd>${CONSOLES[j.console]}</dd>` : ''}<dt>Auteur</dt><dd>${esc(j.auteur)}</dd><dt>Licence</dt><dd>${esc(j.licence)}</dd><dt>Taille</dt><dd>${poids(j.taille)}</dd></dl>
      ${j.images.length > 1 ? `<div class="captures">${j.images.slice(1).map(() => '<img alt="">').join('')}</div>` : ''}
      <div class="choix" style="margin-top:14px"><button class="btn" data-lien="${esc(j.source)}">Page du jeu</button><button class="btn" data-action="fermer">Fermer</button></div></div></div>`, true);
  document.querySelectorAll('#modale .captures img').forEach((img, i) => avecSecours(img, j.images[i + 1]));
  if (j.images[0]) poserImage($('#modale .pochette'), j.images[0], 'distante');
}
function majInstallation() {
  for (const el of document.querySelectorAll('[data-cle]')) {
    const j = jeuEnLigne(el.dataset.cle);
    const place = el.querySelector('.place-installer');
    if (j && place) place.innerHTML = boutonInstaller(j);
  }
}
let chargement = null;
function charger() {
  if (chargement) return chargement;
  S.erreur = '';
  chargement = api.enLigne().then((r) => { S.enLigne = r; }, (e) => {
    if (S.enLigne) toast(e.message, true);
    else S.erreur = e.message;
  }).finally(() => {
    chargement = null;
    if (S.page !== 'galerie') afficher();
  });
  return chargement;
}

/* ------------------------------------------- Réglages ------------------------------------------- */
function vueReglages() {
  const g = S.galerie;
  const ignores = S.enLigne ? S.enLigne.ignores : [];
  const total = g.jeux.reduce((n, j) => n + j.octets, 0);
  vue.innerHTML = `<div class="page etroite"><h1 class="page-title">Réglages</h1>
    <h2 class="section-title">Mes dossiers</h2><div class="panel">
      <div class="reglage"><div>Dossier de la galerie<small class="chemin">${esc(chemin(g.dossier)) || 'Pas encore choisi'}</small><small>${nombre(g.jeux.length, 'jeu', 'jeux')}, ${poids(total)} avec les dossiers suivis</small></div><div class="boutons">${TELEPHONE ? '' : '<button class="btn petit-btn" data-action="ouvrir-dossier">Ouvrir</button>'}<button class="btn petit-btn" data-action="changer-dossier">${g.dossier ? 'Changer' : 'Choisir'}</button></div></div>
      ${g.suivis.map((d) => `<div class="reglage"><div>Dossier suivi<small class="chemin">${esc(chemin(d))}</small></div><button class="btn petit-btn" data-oublier="${esc(d)}">Ne plus suivre</button></div>`).join('')}
      <div class="reglage"><div>Suivre un autre dossier<small>Ses jeux apparaissent dans la galerie sans être copiés.</small></div><button class="btn petit-btn" data-action="suivre">Choisir</button></div>
    </div>
    <h2 class="section-title">Bibliothèque en ligne</h2><div class="panel">
      <div class="reglage"><div>Dépôt des jeux<small class="chemin">github.com/${esc(S.depot)}</small></div><button class="btn petit-btn" data-lien="https://github.com/${esc(S.depot)}/releases">Voir</button></div>
      <div class="reglage"><div>Ajouter un jeu au dépôt<small>Pour qui gère le dépôt. Jeux libres, ou partagés avec l'accord de leur auteur.</small></div><button class="btn petit-btn" data-action="proposer">Ajouter</button></div>
      ${ignores.length ? `<div class="reglage"><div>${nombre(ignores.length, 'jeu du dépôt n’est pas affiché', 'jeux du dépôt ne sont pas affichés')}<ul class="ignores">${ignores.map((j) => `<li>${esc(j.titre)} : il manque ${esc(j.manque.join(', '))}</li>`).join('')}</ul></div></div>` : ''}
    </div>
    <h2 class="section-title">À propos</h2><div class="panel apropos"><p>ROM Library ${esc(S.version)}. Aucun jeu du commerce ni BIOS n'est fourni. Tes jeux restent sur ton ${TELEPHONE ? 'téléphone' : 'ordinateur'}.</p>
      <p class="muted">${TELEPHONE ? 'Game Boy, Game Boy Advance et Nintendo DS' : 'Game Boy, Nintendo DS, Nintendo 3DS, GameCube, Wii et Wii U'} sont des marques de Nintendo, qui n'est pas lié à ce logiciel.</p></div></div>`;
}
function proposer() {
  modale(`<h2>Ajouter un jeu au dépôt</h2><p class="muted">GitHub s'ouvre avec la page déjà remplie. Il te reste à y ${TELEPHONE ? 'joindre' : 'glisser'} la ROM et ses images, puis à publier.</p>
    <form id="formAjout">
      <label class="champ">Nom du jeu<input class="input" name="titre" required maxlength="120"></label>
      <label class="champ">Auteur<input class="input" name="auteur" required maxlength="120"></label>
      <label class="champ">Licence<select class="select" name="licence" required><option value="">Choisir…</option>${LICENCES.map((l) => `<option>${l}</option>`).join('')}</select></label>
      <label class="champ">Page d'origine du jeu<input class="input" name="source" type="url" required placeholder="https://" pattern="https://.+"></label>
      <label class="champ">Description<textarea class="input" name="description" maxlength="3000"></textarea></label>
      <div class="choix"><button class="btn primary">Continuer sur GitHub</button><button type="button" class="btn" data-action="fermer">Annuler</button></div>
    </form>`);
  $('#formAjout input').focus();
}

/* ------------------------------------------- Actions ------------------------------------------- */
const VUES = { galerie: vueGalerie, enligne: vueEnLigne, reglages: vueReglages };
function afficher() {
  if (S.galerie) VUES[S.page]();
}
function aller(page) {
  if (S.page !== page) vue.scrollTop = 0;
  S.page = page;
  for (const b of document.querySelectorAll('.nav-link')) b.classList.toggle('active', b.dataset.go === page);
  if (page !== 'galerie' && !S.enLigne) charger();
  afficher();
}
function bilan(r) {
  if (!r) return;
  aller('galerie');
  majGalerie(r.galerie);
  const dit = [];
  if (r.ajoutes) dit.push(nombre(r.ajoutes, 'jeu ajouté', 'jeux ajoutés'));
  if (r.deja) dit.push(`${nombre(r.deja, 'jeu était', 'jeux étaient')} déjà là`);
  if (r.erreurs.length) dit.push(r.erreurs[0] + (r.erreurs.length > 1 ? ` (et ${nombre(r.erreurs.length - 1, 'autre', 'autres')})` : ''));
  toast(dit.join(' · ') || 'Aucun jeu trouvé.', r.erreurs.length > 0);
}
async function dossiers(promesse) {
  const r = await tenter(promesse);
  if (!r) return;
  majGalerie(r.galerie);
  toast(r.nouveaux ? nombre(r.nouveaux, 'jeu trouvé', 'jeux trouvés') : 'Aucun nouveau jeu dans ce dossier.');
}
// Sur téléphone, le dossier de la galerie se choisit avant le premier jeu
async function dossierPret() {
  if (S.galerie.dossier) return true;
  toast('Choisis d’abord où ranger tes jeux.');
  await ACTIONS['changer-dossier']();
  return !!S.galerie.dossier;
}
const ACTIONS = {
  ajouter: async () => { if (await dossierPret()) bilan(await tenter(api.ajouter())); },
  relie: () => { localStorage.setItem('relie', S.galerie.dossier); afficher(); },
  suivre: () => dossiers(api.suivre()),
  'changer-dossier': async () => {
    const premier = !S.galerie.dossier;
    const r = await tenter(api.changerDossier());
    if (!r) return;
    majGalerie(r.galerie);
    toast(r.nouveaux ? nombre(r.nouveaux, 'jeu trouvé', 'jeux trouvés') : premier ? 'Dossier choisi' : 'Aucun nouveau jeu dans ce dossier.');
  },
  'ouvrir-dossier': () => tenter(api.ouvrirDossier()),
  emulateur: () => tenter(api.boutique('virtual-gba-ds')),
  recharger: () => { charger(); afficher(); },
  proposer,
  fermer: fermerModale,
};
document.addEventListener('click', async (e) => {
  const c = (s) => e.target.closest(s);
  let b;
  if ((b = c('[data-go]'))) aller(b.dataset.go);
  else if ((b = c('[data-action]'))) ACTIONS[b.dataset.action]();
  else if ((b = c('[data-favori]'))) {
    const j = S.galerie.jeux.find((x) => x.id === b.dataset.favori);
    majGalerie(await tenter(api.modifier(j.id, { favori: !j.favori })));
  } else if ((b = c('[data-jouer]'))) jouer(b.dataset.jouer);
  else if ((b = c('[data-fiche]'))) fiche(b.dataset.fiche);
  else if ((b = c('[data-option]'))) option(b.closest('[data-id]').dataset.id, b.dataset.option);
  else if ((b = c('[data-filtre]'))) { S.filtre = b.dataset.filtre; afficher(); }
  else if ((b = c('[data-installer]'))) dossierPret().then((pret) => pret && tenter(api.installer(b.dataset.installer)));
  else if ((b = c('[data-annuler]'))) tenter(api.annuler(b.dataset.annuler));
  else if ((b = c('[data-detail]'))) detail(b.dataset.detail);
  else if ((b = c('[data-oublier]'))) majGalerie(await tenter(api.oublier(b.dataset.oublier)));
  else if ((b = c('[data-boutique]'))) { fermerModale(); tenter(api.boutique(b.dataset.boutique)); }
  else if ((b = c('[data-lien]'))) tenter(api.lien(b.dataset.lien));
  else if (e.target.classList.contains('voile') && !e.target.dataset.question && !$('#modale form')) fermerModale();
});
document.addEventListener('submit', async (e) => {
  e.preventDefault();
  const champs = Object.fromEntries(new FormData(e.target));
  if (e.target.id === 'formNom') {
    const { id } = e.target.dataset;
    majGalerie(await tenter(api.modifier(id, champs)));
    fiche(id);
  }
  if (e.target.id === 'formAjout') {
    await tenter(api.pageAjout(champs));
    fermerModale();
  }
});
vue.addEventListener('change', (e) => { if (e.target.id === 'tri') { S.tri = e.target.value; localStorage.setItem('tri', S.tri); afficher(); } });
$('#recherche').addEventListener('input', (e) => {
  S.recherche = e.target.value.trim();
  if (S.page === 'reglages') aller('galerie');
  else afficher();
});
window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('#modale .voile') && !$('#modale .voile').dataset.question) fermerModale(); });
let survols = 0;
const survol = (n) => { survols = Math.max(0, n); document.body.classList.toggle('depose', survols > 0); };
window.addEventListener('dragenter', (e) => { if (e.dataTransfer.types.includes('Files')) survol(survols + 1); });
window.addEventListener('dragleave', () => survol(survols - 1));
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', async (e) => {
  e.preventDefault();
  survol(0);
  if (e.dataTransfer.files.length) bilan(await tenter(api.deposer(e.dataTransfer.files)));
});
api.surInstallation((d) => { S.installation = d; majInstallation(); });
api.surInstalle((d) => {
  S.galerie = d.galerie;
  if (S.page === 'galerie') afficher();
  else majInstallation();
  toast(d.erreur ? `${d.titre} : ${d.erreur}` : `${d.titre} est installé`, !!d.erreur);
});
// De retour sur la fenêtre : temps de jeu et dossiers à jour
window.addEventListener('focus', async () => {
  const r = await api.actualiser().catch(() => null);
  if (!r || JSON.stringify(r.galerie) === JSON.stringify(S.galerie)) return;
  S.galerie = r.galerie;
  if (S.page === 'galerie' && !$('#modale').innerHTML) afficher();
});

/* ------------------------------------------ Démarrage ------------------------------------------ */
(async () => {
  Object.assign(S, await api.etat());
  EdnidUI.init({ accentVars: ['--accent'], softVar: '--accent-soft', accountEl: $('#ednidAccount') });
  try { EdnidWhatsNew.show({ appId: 'ednid-roms', appName: 'ROM Library', version: S.version, openExternal: api.lien }); } catch { /* hors ligne */ }
  aller('galerie');
  const r = await tenter(api.actualiser());
  if (r) majGalerie(r.galerie);
})();
})();
