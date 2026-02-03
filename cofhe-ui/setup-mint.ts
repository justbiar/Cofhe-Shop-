import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import { createMint, setAuthority, AuthorityType } from "@solana/spl-token";
import * as fs from "fs";
import * as os from "os";
// Try to load dotenv if available (some networks block npm installs). If it's
// not installed we continue and rely on environment variables set in the shell.
try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const dotenv = require("dotenv");
    dotenv.config();
} catch (e) {
    console.warn("dotenv not available, continuing with process.env (set env vars manually)");
}

// 1. Ayarlar
const PROGRAM_ID = new PublicKey("GCMPUNEvAR8WgaR9hsPiTrpMbiAZ1w2WgarxM8Rs7cyk");
const RPC_URL = process.env.RPC_URL ?? "https://api.devnet.solana.com";

// Helper: load wallet from env or default solana path
function loadWalletFromEnv(): Keypair {
    const homeDir = os.homedir();
    const keypairPathEnv = process.env.SOLANA_KEYPAIR_PATH;
    const secretKeyEnv = process.env.SOLANA_SECRET_KEY;

    if (secretKeyEnv) {
        // Try parse as JSON array first
        try {
            const arr = JSON.parse(secretKeyEnv);
            return Keypair.fromSecretKey(Uint8Array.from(arr));
        } catch (e) {
            // If not JSON, assume base58 — avoid adding heavy deps; rethrow for now
            throw new Error("SOLANA_SECRET_KEY provided but not valid JSON array. Use JSON array of numbers.");
        }
    }

    const keypairPath = keypairPathEnv ?? `${homeDir}/.config/solana/id.json`;
    if (!fs.existsSync(keypairPath)) {
        throw new Error(`Keypair file not found at ${keypairPath}. Set SOLANA_KEYPAIR_PATH or create the file.`);
    }
    const secretKey = Uint8Array.from(JSON.parse(fs.readFileSync(keypairPath, "utf-8")));
    return Keypair.fromSecretKey(secretKey);
}

const main = async () => {
    const wallet = loadWalletFromEnv();
    const connection = new Connection(RPC_URL, "confirmed");

    console.log(`🚀 İşlem Başlıyor... Cüzdan: ${wallet.publicKey.toBase58()}`);

    // quick balance check
    const lamports = await connection.getBalance(wallet.publicKey);
    console.log(`💰 Cüzdan bakiyesi: ${lamports / 1e9} SOL`);
    if (lamports < 1e7) {
        console.warn("Uyarı: Cüzdan düşük bakiye — mint işlemi için yeterli olmayabilir.");
    }

    // 3. Programın PDA Adresini Bul (Gelecekteki Patron)
    const [programPda] = PublicKey.findProgramAddressSync([Buffer.from("authority")], PROGRAM_ID);
    console.log(`🏦 Program PDA (Yeni Patron): ${programPda.toBase58()}`);

    try {
        // 4. Yeni Token Oluştur (Mint Authority = SEN)
        console.log("🪙 Yeni Token oluşturuluyor...");
        const mint = await createMint(connection, wallet, wallet.publicKey, null, 9);
        console.log(`✅ Token Oluşturuldu! Adresi: ${mint.toBase58()}`);

        // 5. Yetkiyi Devret (Sen -> Program PDA)
        console.log("🤝 Yetki Programa devrediliyor...");
        await setAuthority(connection, wallet, mint, wallet.publicKey, AuthorityType.MintTokens, programPda);

        console.log("\n🎉 İŞLEM TAMAM!");
        console.log("---------------------------------------------------");
        console.log("Şimdi page.tsx dosyana git ve şu satırı güncelle:");
        console.log(`const COFFEE_TOKEN_MINT = new PublicKey("${mint.toBase58()}");`);
        console.log("---------------------------------------------------");
    } catch (err) {
        console.error("İşlem sırasında hata oluştu:", err);
        process.exitCode = 1;
    }
};

main().catch((err) => {
    console.error(err);
    process.exitCode = 1;
});