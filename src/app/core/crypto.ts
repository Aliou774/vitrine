/** Outils cryptographiques (Web Crypto, exécutés dans le navigateur) */

const enc = new TextEncoder();

export function toHex(buf: ArrayBuffer | Uint8Array): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function randomHex(bytes = 16): string {
  return toHex(crypto.getRandomValues(new Uint8Array(bytes)));
}

/** Clé aléatoire encodée en base64url (liens de partage, tickets) */
export function randomKey(bytes = 24): string {
  const b = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Hachage lent PBKDF2-SHA256 (150 000 itérations, sel unique) : seul ce hachage est enregistré,
 * jamais le code lui-même.
 */
export async function hashSecret(secret: string, saltHex: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), 'PBKDF2', false, ['deriveBits']);
  const salt = new Uint8Array(saltHex.match(/../g)!.map((h) => parseInt(h, 16)));
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 150_000 }, key, 256);
  return toHex(bits);
}

const B32 = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sans 0/O/1/I pour éviter les confusions

/** Clé de secours lisible : XXXX-XXXX-XXXX-XXXX-XXXX */
export function newRecoveryKey(): string {
  const b = crypto.getRandomValues(new Uint8Array(20));
  const chars = [...b].map((x) => B32[x % B32.length]).join('');
  return chars.match(/.{4}/g)!.join('-');
}

export function normalizeRecoveryKey(k: string): string {
  return k.toUpperCase().replace(/[^A-Z0-9]/g, '');
}
