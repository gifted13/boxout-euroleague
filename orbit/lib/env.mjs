import { Problem } from './problem.mjs';

export const env = (name) => globalThis.Netlify?.env?.get?.(name) ?? process.env[name];

/** The only two settings that live in Netlify. Everything else is set inside Orbit. */
export function secrets() {
  const password = env('APP_PASSWORD') || '';
  const secret = env('APP_SECRET') || '';
  const missing = [];
  if (password.length < 12) missing.push('APP_PASSWORD με τουλάχιστον 12 χαρακτήρες');
  if (secret.length < 32) missing.push('APP_SECRET με τουλάχιστον 32 χαρακτήρες');
  if (missing.length) throw new Problem(`Λείπει από το Netlify: ${missing.join(' και ')}. Πρόσθεσέ το στα Environment variables και κάνε νέο deploy.`, 503);
  return { password, secret };
}

/** The one public address, as every platform knows it. */
export const originOf = (req) => (env('URL') || new URL(req.url).origin).replace(/\/+$/, '');
