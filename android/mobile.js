'use strict';
// ROM Library sur téléphone : des icônes aux onglets, et la touche Retour d'Android.
(() => {
  const icones = {
    galerie: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>',
    enligne: '<path d="M12 4v11M7.500 11l4.500 4.500 4.500-4.500M4.500 20h15"/>',
    reglages: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  };
  for (const b of document.querySelectorAll('.nav-link')) {
    b.insertAdjacentHTML('afterbegin', `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${icones[b.dataset.go]}</svg>`);
  }
  // La barre du haut crée un cadre qui retiendrait les onglets : ils en sortent
  document.body.append(document.querySelector('.nav'));

  window.ednidRetour = () => {
    const m = document.querySelector('#modale .voile');
    if (m) {
      if (m.dataset.question) m.click(); // répond « non »
      else document.querySelector('#modale').innerHTML = '';
      return true;
    }
    const galerie = document.querySelector('.nav-link[data-go="galerie"]');
    if (galerie.classList.contains('active')) return false;
    galerie.click();
    return true;
  };
})();
