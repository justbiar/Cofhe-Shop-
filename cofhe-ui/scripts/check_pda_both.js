// node scripts/check_pda_both.js <WALLET_PUBKEY>
const { Connection, PublicKey } = require('@solana/web3.js');
const args = process.argv.slice(2);
if (args.length < 1) { console.error('Usage: node scripts/check_pda_both.js <WALLET_PUBKEY>'); process.exit(1); }
const owner = new PublicKey(args[0]);
const program = new PublicKey('GCMPUNEvAR8WgaR9hsPiTrpMbiAZ1w2WgarxM8Rs7cyk');
const conn = new Connection(process.env.RPC_URL || 'https://api.devnet.solana.com', 'confirmed');

function parseAccount(buf) {
  const out = {};
  out.len = buf.length;
  out.discriminator = buf.slice(0,8).toString('hex');
  out.authority = buf.slice(8,40).toString('hex');
  out.euint = buf.slice(40,56).toString('hex');
  const baseOffset = 8+32; const euintSize = 16; const offset = baseOffset + euintSize;
  if (buf.length < offset+4) { out.error = 'too small for ciphertext len'; return out; }
  const le = buf.readUInt32LE(offset); const be = buf.readUInt32BE(offset); out.cipherLenLE = le; out.cipherLenBE = be;
  let cipherLen = le;
  if (le > buf.length) { if (be <= buf.length) cipherLen = be; else { out.error='ciphertext length out of bounds (both endians)'; return out; } }
  out.chosenCipherLen = cipherLen;
  const cstart = offset+4; const cend = cstart + cipherLen;
  if (cend > buf.length) { out.error='ciphertext end out of bounds'; return out; }
  out.cipherHex = buf.slice(cstart,cend).toString('hex');
  if (cend + 4 > buf.length) { out.handleLenLE = null; out.handleLenBE = null; out.handle='(missing)'; return out; }
  const hle = buf.readUInt32LE(cend); const hbe = buf.readUInt32BE(cend); out.handleLenLE = hle; out.handleLenBE = hbe;
  let handleLen = hle;
  if (hle > buf.length) { if (hbe <= buf.length) handleLen = hbe; else { out.error='handle length out of bounds (both endians)'; return out; } }
  const hstart = cend+4; const hend = hstart + handleLen;
  if (hend > buf.length) { out.error='handle end out of bounds'; return out; }
  out.handle = buf.slice(hstart, hend).toString('utf8');
  return out;
}

(async()=>{
  const pda1 = PublicKey.findProgramAddressSync([Buffer.from('coffee_account'), owner.toBuffer()], program)[0];
  const pda2 = PublicKey.findProgramAddressSync([Buffer.from('coffee_account_v2'), owner.toBuffer()], program)[0];
  console.log('owner', owner.toBase58());
  console.log('pda v1', pda1.toBase58());
  console.log('pda v2', pda2.toBase58());
  const a1 = await conn.getAccountInfo(pda1, 'confirmed');
  const a2 = await conn.getAccountInfo(pda2, 'confirmed');
  if (!a1) console.log('pda v1: NOT FOUND'); else { console.log('pda v1 lamports', a1.lamports); const parsed = parseAccount(Buffer.from(a1.data)); console.dir(parsed, {depth:4}); }
  if (!a2) console.log('pda v2: NOT FOUND'); else { console.log('pda v2 lamports', a2.lamports); const parsed = parseAccount(Buffer.from(a2.data)); console.dir(parsed, {depth:4}); }
})();
