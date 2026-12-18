// CSPRNG-based id suffix shared by record-id generators.
// crypto.getRandomValues works in Node and in browsers (no secure-context
// requirement, unlike crypto.randomUUID), so ids never depend on Math.random.

export function randomHex(bytes = 4) {
  const buf = new Uint8Array(bytes);
  globalThis.crypto.getRandomValues(buf);
  return Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join('');
}
