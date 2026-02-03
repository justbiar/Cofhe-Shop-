// Usage: node scripts/mint_local.js [WALLET_KEYPAIR_PATH]
// Calls the brewCoffee instruction using the local keypair and prints the tx/signature or error logs.

const anchor = require('@coral-xyz/anchor');
const { PublicKey } = require('@solana/web3.js');

const PROGRAM_ID = new PublicKey('GCMPUNEvAR8WgaR9hsPiTrpMbiAZ1w2WgarxM8Rs7cyk');

// Use a minimal IDL compatible with the frontend to avoid idl coder errors
const IDL = {
  version: "0.1.0",
  name: "cofhe",
  instructions: [
    {
      name: "brewCoffee",
      accounts: [
        { name: "mint", isMut: true },
        { name: "userTokenAccount", isMut: true },
        { name: "programAuthority" },
        { name: "signer", isMut: true },
        { name: "tokenProgram" },
        { name: "associatedTokenProgram" },
        { name: "systemProgram" }
      ],
      args: []
    }
  ],
  accounts: [
    { name: "CoffeeAccount", type: { kind: "struct", fields: [] } }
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

  const { getAssociatedTokenAddress } = require('@solana/spl-token');
  const [authorityPda] = PublicKey.findProgramAddressSync([Buffer.from('authority')], PROGRAM_ID);

  try {
      console.log('Building brewCoffee instruction for simulation...');
      const userAta = await getAssociatedTokenAddress(new PublicKey('72NbWzjTUXUPZrQxdGAVtWheCZYYjs6FmKhsXGhbJbtZ'), keypair.publicKey);
      const ix = await program.methods.brewCoffee().accounts({
        mint: new PublicKey('72NbWzjTUXUPZrQxdGAVtWheCZYYjs6FmKhsXGhbJbtZ'),
        userTokenAccount: userAta,
        programAuthority: authorityPda,
        signer: keypair.publicKey,
      }).instruction();

      const tx = new anchor.web3.Transaction().add(ix);
      tx.feePayer = keypair.publicKey;
      tx.recentBlockhash = (await connection.getLatestBlockhash()).blockhash;
      tx.sign(keypair);

      console.log('Simulating transaction...');
      const sim = await connection.simulateTransaction(tx);
      console.log('Simulation result:', JSON.stringify(sim, null, 2));
      if (sim.value.err) {
        console.error('Simulated error:', sim.value.err);
        if (sim.value.logs) console.error('Logs:\n', sim.value.logs.join('\n'));
        process.exit(1);
      }
      // If simulation passed, try sending for real
      console.log('Simulation OK, sending transaction...');
      const sig = await connection.sendRawTransaction(tx.serialize());
      await connection.confirmTransaction(sig, 'confirmed');
      console.log('brewCoffee sent, sig:', sig);
  } catch (err) {
    console.error('BREW ERROR:', err);
    if (err.logs) console.error('logs:', err.logs);
    if (err.txSig) console.error('txSig:', err.txSig);
    process.exit(1);
  }
}

main().catch(e => { console.error(e); process.exit(1); });
