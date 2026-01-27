const { PublicKey } = require("@solana/web3.js");

// BURAYA EN SON DEPLOY ETTİĞİN PROGRAM ID'Yİ YAZ 👇
const PROGRAM_ID = new PublicKey("AcokEw5C6q6TxvucG1DkpPSYgLme1QBedSGUrjXJKURv");

const [pda] = PublicKey.findProgramAddressSync(
    [Buffer.from("authority")],
    PROGRAM_ID
);

console.log("\n------------------------------------------------");
console.log("🔥 YENİ PATRON (PDA) ADRESİ: ", pda.toBase58());
console.log("------------------------------------------------\n");