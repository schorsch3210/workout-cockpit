// Merkt sich das Angebot des Browsers zum Installieren. Es kann kommen, bevor die App fertig geladen ist,
// deshalb steht dieses Skript im Kopf der Seite. Benutzt wird es in shell.js.
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  window.installOffer = e;
});
