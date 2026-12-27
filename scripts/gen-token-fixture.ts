// Generates tokens with the REAL Node implementation so the Rust verifier is tested against it (cross-language contract).
process.env.NODE_ENV = 'test';
process.env.SESSION_SECRET = 'n'.repeat(48);
const { signToken } = await import('../server/core/crypto.ts');
import fs from 'node:fs';
const valid = signToken('access', { sub: 'u-abc123', sid: 'sid-1', ep: 3, exp: 4102444800000 });
const expired = signToken('access', { sub: 'u-abc123', sid: 'sid-1', ep: 3, exp: 1000 });
const out = { secret: 'n'.repeat(48), valid, expired, tampered: valid.slice(0, -2) + (valid.endsWith('A') ? 'B' : 'A') + valid.slice(-1) };
fs.writeFileSync('rust/crates/arasteh-core/tests/fixtures/node_tokens.json', JSON.stringify(out, null, 2));
console.log('fixture written');
