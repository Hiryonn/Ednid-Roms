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
  const options = { donnees: path.join(d, 'data'), dossier: path.join(d, 'galerie'), donneesEmulateurs: [emu, path.join(d, 'emu3ds'), path.join(d, 'emuwii')] };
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
  ecrire('emulateur/bibliotheque.json', JSON.stringify({ jeux: { [id]: { temps: 90, joue: 5 } } }));
  l = G.lister();
  assert.equal(l.jeux.find((x) => x.id === id).temps, 90);

  /* ---- Jeux 3DS, GameCube, Wii et Wii U ---- */
  const disque = (wii, numero, n = 0) => { const b = Buffer.alloc(0x400); b.write(numero); b[6] = n; b.writeUInt32BE(wii ? 0x5d1c9ea3 : 0xc2339f3d, wii ? 0x18 : 0x1c); b.write('NOM DU DISQUE', 0x20); return b; };
  const place = (b, debut, n = debut + 0x200) => { const r = Buffer.alloc(n); b.copy(r, debut, 0, 0x100); return r; };
  const wbfs = place(disque(true, 'RWBE01'), 0x200); wbfs.write('WBFS'); wbfs[8] = 9;
  const ciso = place(disque(false, 'GCIE01'), 0x8000); ciso.write('CISO');
  const rvz = place(disque(true, 'RVZE01').subarray(0, 0x80), 0x58); rvz.write('RVZ\x01', 0, 'latin1');
  const ncsd = Buffer.alloc(0x400); ncsd.write('NCSD', 0x100);
  const cia = (genre) => { const b = Buffer.alloc(0x2500); b.writeUInt32LE(0x2020, 0); b.writeUInt32BE(0x10004, 0x2040); b.write(genre, 0x2040 + 0x140 + 0x4c, 'hex'); return b; };
  const attendus = [
    ['Mon disque (Europe).iso', disque(false, 'GAAE01'), 'gc', 'Mon disque'], ['Mon disque (Disc 2).gcm', disque(false, 'GAAE01', 1), 'gc', 'Mon disque (disque 2)'],
    ['RABE01.iso', disque(true, 'RABE01'), 'wii', 'NOM DU DISQUE'], ['a wbfs.wbfs', wbfs, 'wii', 'a wbfs'], ['a ciso.ciso', ciso, 'gc', 'a ciso'], ['a rvz.rvz', rvz, 'wii', 'a rvz'],
    ['Cartouche decrypted.3ds', ncsd, '3ds', 'Cartouche'], ['Installable.cia', cia('00040000'), '3ds', 'Installable'], ['Archive.wua', Buffer.alloc(300, 7), 'wiiu', 'Archive'],
    ['Disque.iso', Buffer.concat([Buffer.from('WUP-'), Buffer.alloc(0x200)]), 'wiiu', 'Disque'],
  ];
  const gros = attendus.map(([nom, b], i) => ecrire(`gros/${i}/${nom}`, b));
  for (const x of ['code/jeu.rpx', 'content/a']) ecrire('gros/dossier/' + x, Buffer.alloc(1000));
  gros.push(ecrire('gros/dossier/meta/meta.xml', '<menu><title_id type="hexBinary" length="8">0005000010101C00</title_id><longname_en type="string">Dossier &amp;\nCie</longname_en></menu>'));
  attendus.push(['meta.xml', null, 'wiiu', 'Dossier & Cie']);
  const { reconnaitre } = require('../src/jeux');
  attendus.forEach(([nom, , c, titre], i) => { const r = reconnaitre(gros[i]); assert.deepEqual([r.console, r.titre], [c, titre], nom); });
  assert.throws(() => reconnaitre(ecrire('maj.cia', cia('0004000e'))), /mise à jour/);
  assert.throws(() => reconnaitre(ecrire('film.iso', Buffer.alloc(0x400))), /pas un disque/);
  for (const nom of ['vide.iso', 'vide.3ds', 'vide.wad', 'vide.wua', 'vide.rvz']) assert.throws(() => reconnaitre(ecrire(nom, Buffer.alloc(0))), /vide ou abîmé/, nom);
  const b2 = await G.ajouter([path.join(d, 'gros')]);
  assert.deepEqual([b2.ajoutes, b2.erreurs], [attendus.length, []]);
  l = G.lister();
  const grosJeux = l.jeux.filter((x) => x.surPlace);
  assert.deepEqual(grosJeux.map((x) => x.fichier).sort(), [...gros].sort(), 'les gros jeux ne sont pas copiés');
  assert.ok(grosJeux.find((x) => x.ext === 'dossier').octets > 2000);
  G.neplusSuivre('rien');
  assert.equal(G.lister().jeux.length, l.jeux.length);
  const unDS = grosJeux.find((x) => x.fichier === gros[6]);
  ecrire('emu3ds/images/x', png);
  ecrire('emu3ds/bibliotheque.json', JSON.stringify({ jeux: { a: { fichier: gros[6], temps: 60, joue: 9, image: 'x' } } }));
  assert.equal(G.lister().jeux.find((x) => x.id === unDS.id).temps, 60);
  assert.match(G.image(unDS.id), /^data:image\/png/);
  assert.equal(G.image(grosJeux.find((x) => x !== unDS).id), '');

  /* ---- Ouvrir dans l'émulateur ---- */
  const E = require('../src/emulateurs');
  const appData = path.join(d, 'appData');
  const lances = [];
  const o = { appData, fetch: async () => ({ json: async () => ({ apps: [{ id: 'virtual-gba-ds' }] }) }), lanceur: async (x) => lances.push(x) };
  const noter = (apps) => ecrire('appData/ednid-factory/library.json', JSON.stringify(apps));
  noter({ installed: { 'virtual-gba-ds': { path: d }, 'virtual-gamecube-wii': { path: path.join(d, 'disparu') } }, custom: [{ id: 'virtual-3ds' }] });
  assert.deepEqual(await E.ouvrir(G.jeu(id), o), { id: 'virtual-gba-ds', nom: 'Virtual GBA / NDS', ouvert: true });
  assert.equal(E.enAttente('virtual-gba-ds', appData), true);
  const note = JSON.parse(fs.readFileSync(path.join(appData, 'Virtual GBA DS', 'a-ouvrir.json')));
  assert.deepEqual([note.id, note.fichier], [id, G.jeu(id).fichier]);
  assert.equal((await E.ouvrir(unDS, o)).ouvert, true);
  assert.deepEqual(await E.ouvrir({ console: 'wii' }, o), { id: 'virtual-gamecube-wii', nom: 'Virtual GameCube / Wii / Wii U', ouvert: false, sorti: false });
  noter({ installed: {} });
  assert.equal((await E.ouvrir(G.jeu(id), o)).sorti, true);
  assert.deepEqual(lances, ['virtual-gba-ds', 'virtual-3ds']);
  for (const x of grosJeux) G.retirer(x.id);
  assert.ok(gros.every((x) => fs.existsSync(x)));

  // Tout est retrouvé à l'ouverture suivante ; changer de dossier garde les anciens jeux visibles
  G.init(options);
  assert.equal(G.jeu(id).titre, 'Nouveau');
  G.changerDossier(path.join(d, 'ailleurs'));
  await G.actualiser();
  assert.equal(G.lister().jeux.length, 3);
  assert.throws(() => G.suivre(path.parse(d).root), /disque entier/);
  console.log('Tout est bon.');
})().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => fs.rmSync(d, { recursive: true, force: true }));
