// Usage: node scripts/open_shop.js [WALLET_KEYPAIR_PATH]
// This script uses the local keypair to call `openShop` on the deployed program

const anchor = require('@coral-xyz/anchor');
const { PublicKey } = require('@solana/web3.js');

const PROGRAM_ID = new PublicKey('GCMPUNEvAR8WgaR9hsPiTrpMbiAZ1w2WgarxM8Rs7cyk');

const IDL = {
  "version": "0.1.0",
  "name": "cofhe",
  "instructions": [
    {"name":"openShop","accounts":[{"name":"coffeeAccount","isMut":true,"isSigner":false},{"name":"signer","isMut":true,"isSigner":true},{"name":"systemProgram","isMut":false,"isSigner":false}],"args":[{"name":"authority","type":"publicKey"}]}
  ],
  "accounts": [
    {"name":"CoffeeAccount","type":{"kind":"struct","fields":[{"name":"authority","type":"publicKey"},{"name":"encryptedBalance","type":"u128"},{"name":"balanceCiphertext","type":"bytes"},{"name":"balanceHandle","type":"string"}]}}
  ]
};

async function main() {
  const keypairPath = process.argv[2] || process.env.SOLANA_KEYPAIR_PATH || (process.env.HOME + '/.config/solana/id.json');
  const rpcUrl = process.env.RPC_URL || 'https://api.devnet.solana.com';

  console.log('Using keypair:', keypairPath);
  const keypair = anchor.web3.Keypair.fromSecretKey(Buffer.from(JSON.parse(require('fs').readFileSync(keypairPath, 'utf8'))));

  const connection = new anchor.web3.Connection(rpcUrl, 'confirmed');
  const wallet = new anchor.Wallet(keypair);
  const provider = new anchor.AnchorProvider(connection, wallet, { preflightCommitment: 'confirmed' });
  anchor.setProvider(provider);

  const program = new anchor.Program(IDL, PROGRAM_ID, provider);

  const ownerPubkey = keypair.publicKey;
  // NOTE: program was built to use the v2 seed (larger account space). Derive with v2.
  const [pda] = PublicKey.findProgramAddressSync([Buffer.from('coffee_account_v2'), ownerPubkey.toBuffer()], PROGRAM_ID);
  console.log('Derived PDA:', pda.toBase58());

  // Check if account exists
  const acc = await connection.getAccountInfo(pda, 'confirmed');
  if (acc) {
    console.log('Account already exists on-chain, nothing to do.');
    return;
  }

  console.log('Sending OpenShop instruction...');
  const tx = await program.methods.openShop(ownerPubkey).accounts({ coffeeAccount: pda, signer: ownerPubkey, systemProgram: anchor.web3.SystemProgram.programId }).rpc({ skipPreflight: true });
  console.log('OpenShop tx signature:', tx);
}

main().catch(err => { console.error(err); process.exit(1); });
