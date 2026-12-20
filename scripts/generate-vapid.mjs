#!/usr/bin/env node
// Generate the VAPID key pair for phone notifications (free).
//
// Run once, on Derek's own machine or in this workspace:
//   node scripts/generate-vapid.mjs
//
// It prints three values. Put them in Cloudflare, never in source:
//   Workers & Pages > active-life-quest > Settings >
//   Variables and secrets
//     VAPID_PUBLIC_KEY   plain variable (safe to show clients)
//     VAPID_PRIVATE_KEY  secret (encrypt it; never commit it)
//     VAPID_SUBJECT      mailto:activelifepersonal@gmail.com
// Then redeploy. Full steps and honest limits: NOTIFICATIONS.md.
//
// Generating a new pair later is allowed, but every subscribed
// device must turn notifications on again, because browsers bind
// the subscription to the public key. Generate once and keep it.
import { generateKeyPairSync } from 'node:crypto';

const { publicKey, privateKey } = generateKeyPairSync('ec', {
  namedCurve: 'prime256v1',
});
const pubJwk = publicKey.export({ format: 'jwk' });
const privJwk = privateKey.export({ format: 'jwk' });

const b64url = (buf) =>
  buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

// Public key as the 65-byte uncompressed point browsers expect.
const publicRaw = Buffer.concat([
  Buffer.from([0x04]),
  Buffer.from(pubJwk.x, 'base64url'),
  Buffer.from(pubJwk.y, 'base64url'),
]);

console.log('VAPID_PUBLIC_KEY=' + b64url(publicRaw));
console.log('VAPID_PRIVATE_KEY=' + privJwk.d);
console.log('VAPID_SUBJECT=mailto:activelifepersonal@gmail.com');
console.log('');
console.log('Set these in Cloudflare (private key as a SECRET), then redeploy.');
console.log('Do not commit the private key. See NOTIFICATIONS.md.');
