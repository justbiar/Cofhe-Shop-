const { Connection, PublicKey } = require('@solana/web3.js');

const conn = new Connection('https://api.devnet.solana.com', 'confirmed');
const PROGRAM_ID = new PublicKey('GCMPUNEvAR8WgaR9hsPiTrpMbiAZ1w2WgarxM8Rs7cyk');
const MINT = new PublicKey('72NbWzjTUXUPZrQxdGAVtWheCZYYjs6FmKhsXGhbJbtZ');

(async () => {
  console.log('🔍 Mint Authority Kontrolü\n');
  
  // Check mint
  const mintInfo = await conn.getAccountInfo(MINT);
  console.log('Mint:', MINT.toBase58());
  console.log('Var mı:', mintInfo ? '✅' : '❌');
  
  if (mintInfo) {
    const data = mintInfo.data;
    const hasAuthority = data[0] === 1;
    
    if (hasAuthority) {
      const authorityBytes = data.slice(4, 36);
      const authority = new PublicKey(authorityBytes);
      console.log('\nMevcut Mint Authority:', authority.toBase58());
      
      const [expectedPda] = PublicKey.findProgramAddressSync([Buffer.from('authority')], PROGRAM_ID);
      console.log('Olması Gereken PDA:', expectedPda.toBase58());
      
      const matches = authority.equals(expectedPda);
      console.log('\nEşleşiyor mu:', matches ? '✅ EVET' : '❌ HAYIR');
      
      if (!matches) {
        console.log('\n⚠️  SORUN: Mint authority yanlış!');
        console.log('Çözüm: node setup-mint.js çalıştır');
      } else {
        console.log('\n✅ Mint authority doğru! Mint çalışmalı.');
      }
    } else {
      console.log('\nMint Authority: YOK (frozen)');
    }
  } else {
    console.log('\n❌ Mint bulunamadı! setup-mint.js çalıştır');
  }
})();
