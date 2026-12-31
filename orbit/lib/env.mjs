import { Problem } from './problem.mjs';

export const env = (name) => globalThis.Netlify?.env?.get?.(name) ?? process.env[name];

/* Nothing has to be set in Netlify. Without APP_PASSWORD the owner picks a
   password inside Orbit, and without APP_SECRET Orbit makes its own. One that
   is there has to be long enough. */
const given = (name, least) => {
  const value = env(name) || '';
  if (value && value.length < least) throw new Problem(`Το ${name} στο Netlify θέλει τουλάχιστον ${least} χαρακτήρες. Άλλαξέ το στα Environment variables και κάνε νέο deploy.`, 503);
  return value;
};
export const givenPassword = () => given('APP_PASSWORD', 12);
export const givenSecret = () => given('APP_SECRET', 32);

/** The one public address, as every platform knows it. */
export const originOf = (req) => (env('URL') || new URL(req.url).origin).replace(/\/+$/, '');
