// Écrit un téléchargement dans un fichier : renvoie sa taille et son empreinte
'use strict';
const crypto = require('crypto');
const fs = require('fs');

module.exports = async function recevoir(corps, vers, attendu, progression) {
  const sortie = await fs.promises.open(vers, 'w');
  try {
    const h = crypto.createHash('sha256');
    let taille = 0;
    for await (const bloc of corps) {
      taille += bloc.length;
      if (taille > attendu) throw new Error('Le fichier reçu ne correspond pas à celui du dépôt.');
      h.update(bloc);
      await sortie.writeFile(bloc);
      progression(taille / attendu);
    }
    return { taille, sha256: h.digest('hex') };
  } finally {
    await sortie.close();
  }
};
