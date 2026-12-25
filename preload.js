'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');

const appel = async (canal, ...a) => {
  const r = await ipcRenderer.invoke(canal, ...a);
  if (!r.ok) throw new Error(r.erreur);
  return r.data;
};

// Launcher Ednid Factory : compte, thème, présence, « Reprendre », compteurs (src/ednid-link.js)
contextBridge.exposeInMainWorld('ednid', {
  prefs: () => ipcRenderer.invoke('ednid:prefs'),
  account: () => ipcRenderer.invoke('ednid:account'),
  on: (ch, cb) => {
    if (['prefs', 'account'].includes(ch)) ipcRenderer.on('ednid:' + ch, (_e, d) => cb(d));
  },
});

contextBridge.exposeInMainWorld('api', {
  etat: () => appel('etat'),
  actualiser: () => appel('actualiser'),
  ajouter: () => appel('ajouter'),
  deposer: (fichiers) => appel('deposer', [...fichiers].map((f) => webUtils.getPathForFile(f)).filter(Boolean)),
  modifier: (id, m) => appel('modifier', id, m),
  image: (id) => appel('image', id),
  choisirImage: (id, url) => appel('choisir-image', id, url),
  montrer: (id) => appel('montrer', id),
  corbeille: (id) => appel('corbeille', id),
  retirer: (id) => appel('retirer', id),

  suivre: () => appel('dossier:suivre'),
  oublier: (d) => appel('dossier:oublier', d),
  changerDossier: () => appel('dossier:changer'),
  ouvrirDossier: () => appel('dossier:ouvrir'),

  enLigne: () => appel('en-ligne'),
  imageEnLigne: (url) => appel('image-en-ligne', url),
  installer: (cle) => appel('installer', cle),
  annuler: (cle) => appel('annuler', cle),
  pageAjout: (fiche) => appel('page-ajout', fiche),
  surInstallation: (cb) => ipcRenderer.on('installation', (_e, d) => cb(d)),
  surInstalle: (cb) => ipcRenderer.on('installe', (_e, d) => cb(d)),

  jouer: (id) => appel('jouer', id),
  enAttente: (id) => appel('en-attente', id),
  boutique: (id) => appel('boutique', id),
  lien: (url) => appel('lien', url),
});
