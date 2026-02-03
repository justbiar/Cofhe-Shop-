const { Connection, PublicKey } = require('@solana/web3.js');
(async ()=>{
  try {
    const owner = new PublicKey('GNVte5p8pLCKB4DST4hiLckEG81Ex752B9jF3G8AvhP4');
    const PROGRAM_ID = new PublicKey('5e4GTEm7n7RDh5sbaXLtW9R8moCewyQNgybAdwTpB7Ck');
    const [pda] = PublicKey.findProgramAddressSync([Buffer.from('coffee_account_v2'), owner.toBuffer()], PROGRAM_ID);
    console.log('PDA:', pda.toString());
    const conn = new Connection('https://api.devnet.solana.com', 'confirmed');
    const info = await conn.getAccountInfo(pda, 'confirmed');
    if (!info) {
      console.log('Account not found');
      return;
    }
    console.log('lamports:', info.lamports);
    console.log('data length:', info.data.length);
    const base64 = info.data.toString('base64');
    const hex = Buffer.from(info.data).toString('hex');
    console.log('data (base64):', base64);
    console.log('data (hex slice 0-400):', hex.slice(0,400));
  } catch (e) {
    console.error(e);
  }
})();
