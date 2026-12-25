import { describe, expect, it } from 'vitest';
import { generateSaltHex, hashPin, verifyPin } from '../crypto';

describe('crypto PIN utilities', () => {
  const hasWebCrypto =
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.subtle !== 'undefined';

  it('generates unique random hex salts and verifies matching vs mismatched PINs', async () => {
    if (!hasWebCrypto) {
      return;
    }
    const salt1 = generateSaltHex(16);
    const salt2 = generateSaltHex(16);
    expect(salt1).toMatch(/^[0-9a-f]{32}$/);
    expect(salt1).not.toBe(salt2);

    const hash = await hashPin('1234', salt1);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(await verifyPin('1234', salt1, hash)).toBe(true);
    expect(await verifyPin('9999', salt1, hash)).toBe(false);
    expect(await verifyPin('', salt1, hash)).toBe(false);
  });
});
