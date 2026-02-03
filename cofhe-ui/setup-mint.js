(async () => {
  try {
    const fs = require('fs');
    const os = require('os');
    const { Connection, Keypair, PublicKey } = require('@solana/web3.js');
    const { createMint, setAuthority, AuthorityType } = require('@solana/spl-token');

    const RPC_URL = process.env.RPC_URL || 'https://api.devnet.solana.com';
    const keypairPath = process.env.SOLANA_KEYPAIR_PATH || `${os.homedir()}/.config/solana/id.json`;
  const PROGRAM_ID = new PublicKey('GCMPUNEvAR8WgaR9hsPiTrpMbiAZ1w2WgarxM8Rs7cyk');

    if (!fs.existsSync(keypairPath)) {
      console.error('Keypair not found at', keypairPath);
      process.exit(1);
    }

    const secret = Uint8Array.from(JSON.parse(fs.readFileSync(keypairPath, 'utf8')));
    const wallet = Keypair.fromSecretKey(secret);

    console.log('Using RPC:', RPC_URL);
    console.log('Wallet:', wallet.publicKey.toBase58());

    const conn = new Connection(RPC_URL, 'confirmed');
    const bal = await conn.getBalance(wallet.publicKey);
    console.log('Balance:', bal / 1e9, 'SOL');

    const [programPda] = PublicKey.findProgramAddressSync([Buffer.from('authority')], PROGRAM_ID);
    console.log('Program PDA:', programPda.toBase58());

    console.log('Creating mint...');
    const mint = await createMint(conn, wallet, wallet.publicKey, null, 9);
    console.log('Mint created:', mint.toBase58());

    console.log('Transferring mint authority to program PDA...');
    await setAuthority(conn, wallet, mint, wallet.publicKey, AuthorityType.MintTokens, programPda);
    console.log('Authority transferred. Done.');
    process.exit(0);
  } catch (err) {
    console.error('Error:', err);
    process.exit(1);
  }
})();
