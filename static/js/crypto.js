// Encryption for the passcode lock, using the browser's built-in Web Crypto.
// The passcode is turned into a key with PBKDF2; the entries are encrypted with AES-GCM.
// Neither the passcode nor the key is ever stored.
const JournalCrypto = (() => {
  const ITERATIONS = 600000; // Slow on purpose, to make guessing a passcode expensive

  const isAvailable = () => Boolean(window.crypto && window.crypto.subtle);

  function toBase64(bytes) {
    let binary = '';
    for (let i = 0; i < bytes.length; i += 8192) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    }
    return btoa(binary);
  }

  const fromBase64 = (value) => Uint8Array.from(atob(value), (char) => char.charCodeAt(0));

  async function createKey(passcode, salt, iterations) {
    const material = await crypto.subtle.importKey(
      'raw', new TextEncoder().encode(passcode.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey(
      { name: 'PBKDF2', hash: 'SHA-256', salt: fromBase64(salt), iterations },
      material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    return { key, salt, iterations };
  }

  const newKey = (passcode) =>
    createKey(passcode, toBase64(crypto.getRandomValues(new Uint8Array(16))), ITERATIONS);

  // The key that belongs to data that was encrypted earlier
  const keyFor = (passcode, box) => createKey(passcode, box.salt, box.iterations);

  async function encrypt(text, { key, salt, iterations }) {
    const iv = crypto.getRandomValues(new Uint8Array(12)); // Must be new every time
    const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text));
    return { app: 'daily-notes', version: 1, salt, iterations, iv: toBase64(iv), data: toBase64(new Uint8Array(data)) };
  }

  // Throws when the key is wrong or the data was changed
  async function decrypt(box, { key }) {
    const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(box.iv) }, key, fromBase64(box.data));
    return new TextDecoder().decode(data);
  }

  return { isAvailable, newKey, keyFor, encrypt, decrypt };
})();
