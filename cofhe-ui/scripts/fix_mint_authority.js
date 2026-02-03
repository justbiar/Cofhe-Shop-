const fs = require('fs');
const os = require('os');
const { Connection, Keypair, PublicKey } = require('@solana/web3.js');
const { setAuthority, AuthorityType } = require('@solana/spl-token');

const RPC_URL = process.env.RPC_URL || 'https://api.devnet.solana.com';
const keypairPath = process.env.SOLANA_KEYPAIR_PATH || `${os.homedir()}/.config/solana/id.json`;
const PROGRAM_ID = new PublicKey('GCMPUNEvAR8WgaR9hsPiTrpMbiAZ1w2WgarxM8Rs7cyk');
const MINT = new PublicKey('72NbWzjTUXUPZrQxdGAVtWheCZYYjs6FmKhsXGhbJbtZ');

(async () => {
  try {
    console.log('🔧 Mint Authority Düzeltme\n');

    if (!fs.existsSync(keypairPath)) {
      console.error('❌ Keypair bulunamadı:', keypairPath);
      process.exit(1);
    }

    const secret = Uint8Array.from(JSON.parse(fs.readFileSync(keypairPath, 'utf8')));
    const wallet = Keypair.fromSecretKey(secret);
    const conn = new Connection(RPC_URL, 'confirmed');

    console.log('Wallet:', wallet.publicKey.toBase58());
    
    const bal = await conn.getBalance(wallet.publicKey);
    console.log('SOL Balance:', (bal / 1e9).toFixed(4), 'SOL\n');

    if (bal < 0.01e9) {
      console.log('⚠️  SOL düşük! Devnet faucet kullan:');
      console.log('solana airdrop 2\n');
    }

    const [programPda] = PublicKey.findProgramAddressSync([Buffer.from('authority')], PROGRAM_ID);
    console.log('Program Authority PDA:', programPda.toBase58());
    console.log('Mint:', MINT.toBase58());

    // Check current authority
    const mintInfo = await conn.getAccountInfo(MINT);
    if (!mintInfo) {
      console.error('\n❌ Mint bulunamadı!');
      process.exit(1);
    }

    const data = mintInfo.data;
    const hasAuthority = data[0] === 1;
    
    if (hasAuthority) {
      const authorityBytes = data.slice(4, 36);
      const currentAuthority = new PublicKey(authorityBytes);
      console.log('Mevcut Authority:', currentAuthority.toBase58());
      
      if (currentAuthority.equals(programPda)) {
        console.log('\n✅ Authority zaten doğru! Değişiklik gerekmez.');
        process.exit(0);
      }
      
      console.log('\n🔄 Authority değiştiriliyor...');
      const sig = await setAuthority(
        conn, 
        wallet, 
        MINT, 
        currentAuthority, 
        AuthorityType.MintTokens, 
        programPda
      );
      
      console.log('✅ Authority güncellendi!');
      console.log('Transaction:', sig);
      console.log('Explorer:', `https://explorer.solana.com/tx/${sig}?cluster=devnet`);
    } else {
      console.log('\n❌ Mint authority frozen! Yeni mint oluştur.');
    }

    process.exit(0);
  } catch (err) {
    console.error('\n❌ HATA:', err.message);
    if (err.logs) console.error('Logs:', err.logs);
    process.exit(1);
  }
})();
