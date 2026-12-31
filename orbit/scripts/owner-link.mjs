// A link with which the owner picks their password inside Orbit.
//   npm run owner-link -- https://my-orbit.netlify.app
// Netlify gets only its fingerprint. Forgotten password? Make another one, put
// its fingerprint in the place of the old one, and deploy.

import { newLink } from '../lib/owner.mjs';

const address = (process.argv[2] || 'https://my-orbit.netlify.app').replace(/\/+$/, '');
const { token, print } = newLink();
console.log(`Στο Netlify, στα Environment variables:\n\n  APP_OWNER_LINK = ${print}\n\nΜετά το deploy άνοιξε αυτόν τον σύνδεσμο. Δουλεύει μία φορά:\n\n  ${address}/#join-${token}\n`);
