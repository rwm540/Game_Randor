import test from 'node:test';
import assert from 'node:assert/strict';
import {
  deriveWalletSessionSecret,
  isValidUsername,
  normalizeWalletAddress,
  sanitizeUsername,
  signSessionToken,
  verifySessionToken,
} from './security';

test('sanitizeUsername strips XSS and SQL injection metacharacters', () => {
  const xss = sanitizeUsername('<script>alert("xss")</script>Ali');
  assert.equal(xss, 'scriptalert(xss)scriptAl');
  assert.equal(xss.includes('<'), false);
  assert.equal(xss.includes('"'), false);

  const sqli = sanitizeUsername("admin'; DROP TABLE players;--");
  assert.equal(sqli.includes("'"), false);
  assert.equal(sqli.includes(';'), false);
  assert.equal(isValidUsername(sanitizeUsername('Sardar_Ali')), true);
  assert.equal(isValidUsername(sanitizeUsername('<>')), false);
});

test('normalizeWalletAddress enforces strict 40-hex EIP-55 pattern', () => {
  assert.equal(
    normalizeWalletAddress('0xAbCdEf1234567890abcdef1234567890abcdef12'),
    '0xabcdef1234567890abcdef1234567890abcdef12'
  );
  assert.equal(normalizeWalletAddress("0x123' OR 1=1--"), null);
  assert.equal(normalizeWalletAddress('not_a_wallet'), null);
});

test('HMAC session token prevents forgery and isolates per-wallet secrets', () => {
  const secret = 'test_hmac_secret_32_bytes_minimum_value';
  const walletA = '0x1111111111111111111111111111111111111111';
  const walletB = '0x2222222222222222222222222222222222222222';

  const tokenA = signSessionToken(walletA, secret);
  assert.equal(verifySessionToken(tokenA, secret), walletA);

  // Tampered wallet address with A's signature must be rejected
  const tampered = `${walletB}.${tokenA.split('.')[1]}`;
  assert.equal(verifySessionToken(tampered, secret), null);

  // Per-wallet secrets differ cryptographically
  assert.notEqual(
    deriveWalletSessionSecret(walletA, secret),
    deriveWalletSessionSecret(walletB, secret)
  );
});
