// Einstellungen und Trainingsauswahl.
import { repeat, ramp, step } from './model.js';
import { RAMP_TEST } from './ftp.js';
import { keyFor } from './profiles.js';
import { TEMPLATES, buildTemplate } from './templates.js';

const FTP_KEY = 'cockpit-ftp';
export function loadFtp() {
  const ftp = Number(localStorage.getItem(keyFor(FTP_KEY)));
  return validFtp(ftp) ? ftp : null;
}
export const saveFtp = (ftp) => localStorage.setItem(keyFor(FTP_KEY), String(ftp));
export const forgetFtp = (profile) => localStorage.removeItem(keyFor(FTP_KEY, profile));
export const validFtp = (ftp) => Number.isInteger(ftp) && ftp >= 50 && ftp <= 600;

const TEST = {
  name: 'Kurztest 5 min', target: 'POWER', unit: '%',
  blocks: [
    ramp(60, 40, 60, { label: 'Einfahren' }),
    repeat(2, step(40, 80, 80, { label: 'Zügig' }), step(40, 50, 50, { label: 'Pause' })),
    step(40, 70, 70, { label: 'Grundlage' }),
    ramp(40, 60, 40, { label: 'Ausfahren' }),
  ],
};

// Gruppen für die Auswahlliste
export const GROUPS = [
  { name: 'Zum Ausprobieren', workouts: [TEST] },
  { name: 'FTP bestimmen', workouts: [RAMP_TEST] },
  ...TEMPLATES.map((t) => ({ name: t.name, workouts: t.variants.map((v) => buildTemplate(t, v, { target: 'POWER', unit: '%' })) })),
];
