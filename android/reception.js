// Sur téléphone, Android écrit le fichier et calcule son empreinte sans passer par la page :
// un gros jeu ne remplit pas la mémoire.
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const { pipeline } = require('stream/promises');

module.exports = async function recevoir(corps, vers, attendu, progression) {
  const taille = () => (fs.statSync(vers, { throwIfNoEntry: false }) || { size: 0 }).size;
  const suivi = setInterval(() => progression(Math.min(1, taille() / attendu)), 300);
  try {
    await pipeline(corps, fs.createWriteStream(vers));
  } finally {
    clearInterval(suivi);
  }
  return { taille: taille(), sha256: await crypto.empreinteFichier('sha256', vers) };
};
