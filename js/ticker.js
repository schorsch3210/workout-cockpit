// Taktgeber in einem eigenen Hintergrundprozess. Der Browser bremst ihn nicht, wenn das Fenster verdeckt ist.
setInterval(() => postMessage(0), 250);
