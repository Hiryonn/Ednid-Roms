// Galerie et bibliothèque en ligne, sans Electron ni internet : npm test
'use strict';
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const G = require('../src/galerie');
const D = require('../src/depot');

const d = fs.mkdtempSync(path.join(os.tmpdir(), 'ednid-roms-'));
const ecrire = (nom, b) => { const p = path.join(d, nom); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, b); return p; };
const rom = (n, couleur = 0) => { const b = Buffer.alloc(0x8000, n); b[0x143] = couleur; b.fill(0, 0x134, 0x143); return b; };
const url = (nom) => `https://github.com/${D.DEPOT}/releases/download/x/${nom}`;
const joint = (nom, b) => ({ name: nom, size: b.length, digest: 'sha256:' + crypto.createHash('sha256').update(b).digest('hex'), browser_download_url: url(nom) });
const texte = '**Auteur** : Alice\r\nLicence : MIT\r\nSource : [page](https://exemple.org/jeu)\r\n\r\nUn jeu.\r\nSource de joie : oui';
const rate = async (p, motif) => assert.rejects(p, motif);

(async () => {
  /* ---- Releases ---- */
  const a = rom(1);
  const bonne = { tag_name: 'jeu', name: 'Mon jeu', body: texte, published_at: '2026-12-24T10:00:00Z', assets: [joint('ecran.png', a), joint('Pochette.png', a), joint('jeu.gb', a)] };
  const lire = (r) => D.lireReleases([{ ...bonne, ...r }]);
  const { jeux: [j] } = lire({});
  assert.deepEqual([j.titre, j.auteur, j.licence, j.source, j.console], ['Mon jeu', 'Alice', 'MIT', 'https://exemple.org/jeu', 'gb']);
  assert.equal(j.description, 'Un jeu.\nSource de joie : oui');
  assert.match(j.images[0], /Pochette/);
  for (const [r, manque] of [
    [{ body: 'Auteur : A\nSource : https://a.fr' }, 'licence'],
    [{ body: 'Auteur : A\nLicence : tous droits réservés\nSource : https://a.fr' }, 'licence libre reconnue'],
    [{ body: 'Auteur : A\nLicence : MIT' }, 'page d’origine (Source)'],
    [{ body: 'Licence : MIT\nSource : https://a.fr' }, 'auteur'],
    [{ assets: [] }, 'fichier du jeu'],
    [{ assets: [{ ...joint('jeu.gb', a), browser_download_url: 'https://ailleurs.example/jeu.gb' }] }, 'fichier du jeu'],
  ]) assert.deepEqual(lire(r).ignores[0].manque, [manque]);
  for (const l of ['GPL-3.0', 'LGPL', 'CC BY-SA 4.0', 'CC-BY-NC-SA', 'Zlib', '0BSD', 'Domaine public', 'Autorisation de l’auteur', 'autorisé par mail']) assert.equal(lire({ body: `Auteur : A\nLicence : ${l}\nSource : https://a.fr` }).jeux.length, 1, l);
  assert.equal(lire({ draft: true }).jeux.length, 0);
  assert.equal(new URL(D.pageAjout({ titre: 'Été & Cie', auteur: 'A' })).searchParams.get('tag'), 'ete-cie');
  await rate(D.charger(async () => ({ status: 404 })), /pas encore ouverte/);

  /* ---- Téléchargement ---- */
  const fetch = (b, ok = true) => async () => ({ ok, status: ok ? 200 : 500, body: (async function* () { yield b.subarray(0, 100); yield b.subarray(100); })() });
  const vers = path.join(d, 'recu.gb');
  await D.telecharger(fetch(a), j, vers);
  assert.ok(fs.readFileSync(vers).equals(a));
  await rate(D.telecharger(fetch(rom(2)), j, vers), /abîmé/);
  await rate(D.telecharger(fetch(a.subarray(0, 500)), j, vers), /incomplet/);
  await rate(D.telecharger(fetch(Buffer.concat([a, a])), j, vers), /ne correspond pas/);
  await rate(D.telecharger(fetch(a, false), j, vers), /500/);
  assert.equal(fs.existsSync(vers), false);
  // Un jeu du commerce (code de jeu et d'éditeur officiels) est refusé, un jeu libre non
  const gba = Buffer.alloc(0x400);
  gba.write('BPEE01', 0xac);
  const nds = Buffer.alloc(0x400);
  nds.write('ADAF01', 0x0c);
  const gb = rom(3);
  gb.write('POKEMON RED', 0x134);
  for (const [nom, b] of [['a.gba', gba], ['a.nds', nds], ['a.gb', gb]]) assert.equal(D.officiel(ecrire(nom, b)), true, nom);
  nds.write('####\0\0', 0x0c);
  gba.write('SBTP01', 0xac);
  for (const [nom, b] of [['b.gba', gba], ['b.nds', nds], ['b.gb', a]]) assert.equal(D.officiel(ecrire(nom, b)), false, nom);

  /* ---- Galerie ---- */
  const emu = path.join(d, 'emulateur');
  const options = { donnees: path.join(d, 'data'), dossier: path.join(d, 'galerie'), donneesEmulateur: emu };
  G.init(options);
  await G.actualiser();
  const s1 = ecrire('source/Zelda like, The (Fr).gb', a);
  ecrire('source/sous/couleur.gb', rom(4, 0x80));
  ecrire('source/copie.gb', a);
  ecrire('source/vide.gba', Buffer.alloc(2));
  const b1 = await G.ajouter([path.join(d, 'source')]);
  assert.deepEqual([b1.ajoutes, b1.deja, b1.erreurs.length], [2, 1, 1]);
  assert.ok(fs.existsSync(s1), 'l’original reste en place');
  let l = G.lister();
  assert.deepEqual(l.jeux.map((x) => path.basename(path.dirname(x.fichier))).sort(), ['Game Boy', 'Game Boy Color']);
  const id = l.jeux.find((x) => x.console === 'gb').id;
  G.modifier(id, { titre: 'Nouveau', favori: true });
  assert.throws(() => G.modifier('__proto__', {}), /plus dans/);

  // Fichier disparu puis revenu : nom et favori sont gardés
  const f = G.jeu(id).fichier;
  const contenu = fs.readFileSync(f);
  fs.rmSync(f);
  assert.equal(G.lister().jeux.length, 1);
  fs.writeFileSync(f, contenu);
  await G.actualiser();
  assert.deepEqual([G.jeu(id).titre, G.jeu(id).favori], ['Nouveau', true]);

  // Dossier suivi : lu sur place, jamais copié ni effacé
  const suivi = ecrire('suivi/autre.gb', rom(5));
  G.suivre(path.join(d, 'suivi'));
  assert.equal(await G.actualiser(), 1);
  G.neplusSuivre(path.join(d, 'suivi'));
  assert.equal(G.lister().jeux.length, 2);
  assert.ok(fs.existsSync(suivi));

  // Installation depuis la bibliothèque en ligne
  const recu = ecrire('data/telechargement.gb', rom(6));
  const png = Buffer.from('89504e470d0a1a0a00000000', 'hex');
  const nouveau = await G.installer(recu, { ...j, titre: 'Jeu : libre ?' }, png);
  assert.equal(path.basename(G.jeu(nouveau).fichier), 'Jeu libre.gb');
  assert.equal(fs.existsSync(recu), false);
  assert.match(G.image(nouveau), /^data:image\/png/);
  assert.equal(G.lister().installes.jeu, nouveau);

  // Données de l'émulateur
  assert.deepEqual(G.lister().emulateur, { present: false, relie: false });
  ecrire('emulateur/bibliotheque.json', JSON.stringify({ dossiers: [path.join(d, 'galerie')], jeux: { [id]: { temps: 90, joue: 5 } } }));
  l = G.lister();
  assert.deepEqual(l.emulateur, { present: true, relie: true });
  assert.equal(l.jeux.find((x) => x.id === id).temps, 90);

  // Tout est retrouvé à l'ouverture suivante ; changer de dossier garde les anciens jeux visibles
  G.init(options);
  assert.equal(G.jeu(id).titre, 'Nouveau');
  G.changerDossier(path.join(d, 'ailleurs'));
  await G.actualiser();
  assert.equal(G.lister().jeux.length, 3);
  assert.throws(() => G.suivre(path.parse(d).root), /disque entier/);
  console.log('Tout est bon.');
})().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => fs.rmSync(d, { recursive: true, force: true }));
