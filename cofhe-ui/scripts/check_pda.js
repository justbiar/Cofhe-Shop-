// Usage: node scripts/check_pda.js <WALLET_PUBLIC_KEY>
// Prints the PDA derived with seed 'coffee_account_v2' and whether balance_ciphertext / balance_handle exist.

const { Connection, PublicKey } = require('@solana/web3.js');
const PROGRAM_ID = new PublicKey('GCMPUNEvAR8WgaR9hsPiTrpMbiAZ1w2WgarxM8Rs7cyk');

async function main() {
  const args = process.argv.slice(2);
  if (args.length < 1) {
    console.error('Usage: node scripts/check_pda.js <WALLET_PUBLIC_KEY>');
    process.exit(1);
  }

  const owner = new PublicKey(args[0]);
  const connection = new Connection(process.env.RPC_URL || 'https://api.devnet.solana.com', 'confirmed');

  const [pda] = PublicKey.findProgramAddressSync([Buffer.from('coffee_account_v2'), owner.toBuffer()], PROGRAM_ID);
  console.log('Derived PDA:', pda.toBase58());

  const info = await connection.getAccountInfo(pda, 'confirmed');
  if (!info) {
    console.log('Account not found on-chain for this PDA (not created / not initialized).');
    process.exit(0);
  }

  console.log('lamports:', info.lamports);
  console.log('data length:', info.data?.length || 0);

  // Parse as in frontend: layout -> discriminator(8) + authority(32) + euint128(16) + vec_len(4) + vec + str_len(4) + str
  const buf = Buffer.from(info.data);
  try {
    const baseOffset = 8 + 32;
    const euintSize = 16;
    const offset = baseOffset + euintSize;
    if (buf.length < offset + 4) {
      console.log('Account data too small to contain ciphertext length.');
      process.exit(0);
    }
    let ciphertextLenLE = buf.readUInt32LE(offset);
    let ciphertextLenBE = buf.readUInt32BE(offset);
    let ciphertextLen = ciphertextLenLE;
    if (ciphertextLenLE > buf.length) {
      if (ciphertextLenBE <= buf.length) ciphertextLen = ciphertextLenBE;
      else throw new Error('Ciphertext length out of bounds (both endians)');
    }
    const ciphertextStart = offset + 4;
    const ciphertextEnd = ciphertextStart + ciphertextLen;
    if (ciphertextEnd > buf.length) throw new Error('Ciphertext length out of bounds');
    const ciphertext = buf.slice(ciphertextStart, ciphertextEnd);

    let handleLenLE = buf.readUInt32LE(ciphertextEnd);
    let handleLenBE = buf.readUInt32BE(ciphertextEnd);
    let handleLen = handleLenLE;
    if (handleLenLE > buf.length) {
      if (handleLenBE <= buf.length) handleLen = handleLenBE;
      else throw new Error('Handle length out of bounds (both endians)');
    }
    const handleStart = ciphertextEnd + 4;
    const handleEnd = handleStart + handleLen;
    if (handleEnd > buf.length) throw new Error('Handle length out of bounds');
    const handle = buf.slice(handleStart, handleEnd).toString('utf8');

    console.log('ciphertext length:', ciphertext.length);
    console.log('ciphertext (hex preview):', ciphertext.slice(0, 32).toString('hex') + (ciphertext.length > 32 ? '...' : ''));
    console.log('handle length:', handle.length);
    console.log('handle preview:', handle.substring(0, 64));
  } catch (e) {
    console.error('Error parsing account data:', e.message || e);
    process.exit(1);
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
