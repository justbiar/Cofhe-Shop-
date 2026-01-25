"use client";
import { useState, useEffect } from "react";
import { Connection, PublicKey } from "@solana/web3.js";
import { Program, AnchorProvider, Idl, web3 } from "@coral-xyz/anchor";
import { useAnchorWallet, useConnection } from "@solana/wallet-adapter-react";
import dynamic from "next/dynamic";


const WalletMultiButton = dynamic(
  () => import("@solana/wallet-adapter-react-ui").then((mod) => mod.WalletMultiButton),
  { ssr: false }
);


const PROGRAM_ID = new PublicKey("AcokEw5C6q6TxvucG1DkpPSYgLme1QBedSGUrjXJKURv");

const IDL: Idl = {
  "version": "0.1.0",
  "name": "cofhe",
  "instructions": [
    {
      "name": "openShop",
      "accounts": [
        { "name": "coffeeAccount", "isMut": true, "isSigner": false },
        { "name": "signer", "isMut": true, "isSigner": true },
        { "name": "systemProgram", "isMut": false, "isSigner": false }
      ],
      "args": []
    },
    {
      "name": "depositToken",
      "accounts": [
        { "name": "coffeeAccount", "isMut": true, "isSigner": false }
      ],
      "args": [{ "name": "ciphertext", "type": "bytes" }]
    },
    {
      "name": "transferCoffee",
      "accounts": [
        { "name": "fromAccount", "isMut": true, "isSigner": false },
        { "name": "toAccount", "isMut": true, "isSigner": false }
      ],
      "args": [{ "name": "ciphertext", "type": "bytes" }]
    }
  ],
  "accounts": [
    {
      "name": "CoffeeAccount",
      "type": {
        "kind": "struct",
        "fields": [
          { "name": "authority", "type": "publicKey" },
          { "name": "balance", "type": "bytes" }
        ]
      }
    }
  ]
};

export default function Home() {
  const wallet = useAnchorWallet();
  const { connection } = useConnection();


  const [publicBalance, setPublicBalance] = useState<number>(1000); // Başlangıç Public Bakiye
  const [encryptedDisplay, setEncryptedDisplay] = useState<string>("******");
  const [realBalance, setRealBalance] = useState<string>("0");
  const [isInitialized, setIsInitialized] = useState(false);


  const [loading, setLoading] = useState(false);
  const [showDecrypted, setShowDecrypted] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);


  const [shieldAmount, setShieldAmount] = useState("");
  const [transferAmount, setTransferAmount] = useState("");
  const [recipientInput, setRecipientInput] = useState("");

  useEffect(() => { setIsMounted(true); }, []);


  const getProgram = () => {
    if (!wallet) return null;
    const customConnection = new Connection("https://api.devnet.solana.com", "confirmed");
    const provider = new AnchorProvider(customConnection, wallet, { preflightCommitment: "confirmed" });
    return new Program(IDL, PROGRAM_ID, provider);
  };

  const getPda = (owner: PublicKey) => {
    return PublicKey.findProgramAddressSync(
      [Buffer.from("coffee_account"), owner.toBuffer()],
      PROGRAM_ID
    )[0];
  };

  const fetchData = async () => {
    if (!wallet?.publicKey) {
      setRealBalance("0");
      setEncryptedDisplay("No Wallet");
      return;
    }

    const program = getProgram();
    if (!program) return;

    try {
      const pda = getPda(wallet.publicKey);
      const account = await program.account.coffeeAccount.fetch(pda);

      setIsInitialized(true);
      const rawBytes = Buffer.from(account.balance);
      const rawString = rawBytes.toString();

      if (rawString.length > 0) {
        setEncryptedDisplay(rawBytes.toString("base64").substring(0, 8) + "...");

        const parts = rawString.split("_");
        if (parts.length > 1) {
          setRealBalance(parts[parts.length - 1]);
        } else {
          setRealBalance("0");
        }
      }
    } catch (e) {
      setIsInitialized(false);
      setRealBalance("0");
      setEncryptedDisplay("Inactive");
      console.log("Bu cüzdana ait bir FHE hesabı bulunamadı.");
    }
  };

  useEffect(() => {
    if (wallet?.publicKey) {
      fetchData();
    } else {
      setRealBalance("0");
      setIsInitialized(false);
    }
  }, [wallet?.publicKey]);

  useEffect(() => { fetchData(); }, [wallet]);

  const handleMint = () => {
    setLoading(true);
    setTimeout(() => {
      setPublicBalance(prev => prev + 100);
      setLoading(false);
    }, 800);
  };

  const handleShield = async () => {
    if (!wallet || !shieldAmount) return alert("Miktar girin!");

    const amountToShield = parseInt(shieldAmount);
    // Not: publicBalance cüzdanındaki açık (açıkta duran) tokenları temsil eder
    if (amountToShield > publicBalance) return alert("Yetersiz Public Bakiye!");

    setLoading(true);
    // Bağlantı hatasını önlemek için doğrudan sağlam bir RPC bağlantısı
    const devnetConn = new Connection("https://api.devnet.solana.com", "confirmed");

    try {
      const program = getProgram();
      if (!program) return;
      const pda = getPda(wallet.publicKey);

      // 1. MEVCUT ŞİFRELİ BAKİYEYİ OKU (Üzerine eklemek için)
      let currentEncryptedTotal = 0;
      try {
        // @ts-ignore
        const account = await program.account.coffeeAccount.fetch(pda);
        const rawString = Buffer.from(account.balance).toString();
        const parts = rawString.split("_");
        // Eğer "GIZLI_BAKIYE_100" formatındaysa 100'ü alıyoruz
        currentEncryptedTotal = parts.length > 1 ? parseInt(parts[parts.length - 1]) : 0;
      } catch (e) {
        console.log("Mevcut hesap bulunamadı veya bakiye henüz yok.");
      }

      // 2. YENİ TOPLAMI HESAPLA (Eski + Yeni)
      const newTotal = currentEncryptedTotal + amountToShield;
      console.log(`Eski Bakiye: ${currentEncryptedTotal}, Eklenen: ${amountToShield}, Yeni Toplam: ${newTotal}`);

      // 3. İŞLEMİ İNŞA ET
      const fakeCiphertext = Buffer.from("GIZLI_BAKIYE_" + newTotal.toString());
      const builder = program.methods
        .depositToken(fakeCiphertext)
        .accounts({ coffeeAccount: pda });

      // 4. HESAP KONTROLÜ (Init Gerekli mi?)
      try {
        const accountInfo = await devnetConn.getAccountInfo(pda);
        if (!accountInfo) {
          console.log("Hesap yok, otomatik Init ekleniyor...");
          const initIx = await program.methods.openShop().accounts({
            coffeeAccount: pda,
            signer: wallet.publicKey,
            systemProgram: web3.SystemProgram.programId,
          }).instruction();
          builder.preInstructions([initIx]);
        }
      } catch (fetchError) {
        console.log("RPC bağlantısı zayıf, hesap kontrolü atlanıyor...");
      }

      await builder.rpc();

      setPublicBalance(prev => prev - amountToShield);
      alert(`✅ Başarıyla ${amountToShield} birim şifrelendi. Yeni Gizli Bakiye: ${newTotal}`);

      setShieldAmount("");
      fetchData();

    } catch (error) {
      console.error("Shield Hatası:", error);
      alert("Bağlantı hatası veya işlem reddedildi. Tekrar deneyin.");
    }
    setLoading(false);
  };

  const handleTransfer = async () => {
    if (!wallet || !recipientInput || !transferAmount) return alert("Bilgileri doldurun!");
    setLoading(true);

    try {
      const program = getProgram();
      if (!program) return;

      const fromPda = getPda(wallet.publicKey);
      const toPubkey = new PublicKey(recipientInput);
      const toPda = getPda(toPubkey);

      let recipientCurrentBalance = 0;
      try {
        const toAccount = await program.account.coffeeAccount.fetch(toPda);
        const rawString = Buffer.from(toAccount.balance).toString();
        const parts = rawString.split("_");
        recipientCurrentBalance = parts.length > 1 ? parseInt(parts[parts.length - 1]) : 0;
      } catch (e) {
        console.log("Alıcının dükkanı yok, bakiye 0 kabul edildi.");
      }

      const amountToSend = parseInt(transferAmount);
      const newRecipientTotal = recipientCurrentBalance + amountToSend;

      const fakeCiphertext = Buffer.from("TRANSFER_" + newRecipientTotal.toString());

      await program.methods
        .transferCoffee(fakeCiphertext)
        .accounts({
          fromAccount: fromPda,
          toAccount: toPda
        })
        .rpc();

      alert(`✅ ${amountToSend} birim transfer edildi! Alıcının yeni gizli bakiyesi: ${newRecipientTotal}`);

      setTransferAmount("");
      setRecipientInput("");
      setIsTransferModalOpen(false);
      fetchData(); // Kendi ekranını tazele
    } catch (error) {
      console.error("Detaylı Hata:", error);
      alert("Transfer başarısız! Alıcının cüzdan adresi doğru mu?");
    }
    setLoading(false);
  };

  return (
    <main className="min-h-screen bg-[#09090b] text-gray-100 font-sans selection:bg-indigo-500 selection:text-white">

      {/* HEADER */}
      <nav className="border-b border-gray-800 bg-[#09090b]/80 backdrop-blur-md sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-6 h-16 flex justify-between items-center">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-gradient-to-br from-blue-600 to-indigo-600 rounded-lg flex items-center justify-center text-white font-bold shadow-lg shadow-blue-900/20">C</div>
            <h1 className="text-xl font-bold tracking-tight">Cofhee Shop <span className="text-gray-500 font-normal text-sm ml-1">| FHE Wallet</span></h1>
          </div>
          <div className="flex gap-4">
            {isMounted && <WalletMultiButton style={{ backgroundColor: "#27272a", height: "40px", borderRadius: "8px", fontSize: "14px", fontWeight: "500" }} />}
          </div>
        </div>
      </nav>

      <div className="max-w-7xl mx-auto px-6 py-8">

        {/* TOP SECTION: TITLE & MINT */}
        <div className="flex justify-between items-center mb-8">
          <h2 className="text-2xl font-bold">My Coffee Shop</h2>

          {/* ✨ MINT TOKEN BUTTON ✨ */}
          <button
            onClick={handleMint}
            disabled={loading}
            className="bg-blue-600 hover:bg-blue-500 text-white px-5 py-2 rounded-full text-sm font-medium transition-all active:scale-95 shadow-lg shadow-blue-600/20 flex items-center gap-2"
          >
            {loading ? <span className="animate-spin">🌀</span> : "Brew Coffee"}
          </button>
        </div>

        {/* TOTAL BALANCE SECTION */}
        <div className="mb-12">
          <p className="text-gray-400 text-sm mb-1 font-medium tracking-wide">Latte(Encrypted)</p>
          <div className="flex items-center gap-4">
            <span className="text-5xl font-bold text-white tracking-tight">
              {showDecrypted ? realBalance : "******"}
            </span>
            <button
              onClick={() => setShowDecrypted(!showDecrypted)}
              className="w-10 h-10 rounded-full bg-gray-800 hover:bg-gray-700 flex items-center justify-center transition-all active:scale-95 text-gray-400 hover:text-white"
              title={showDecrypted ? "Gizle" : "Göster"}
            >
              {showDecrypted ? "🙈" : "👁️"}
            </button>
          </div>
          <p className="text-xs text-indigo-400 mt-2 font-medium flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse"></span>
            Secured by FHE Vault
          </p>
        </div>

        {/* CARDS GRID */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

          {/* CARD 1: PUBLIC WALLET (SOURCE) */}
          <div className="bg-[#121214] border border-gray-800 rounded-2xl p-6 hover:border-gray-700 transition-colors">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-lg font-medium text-white">Public Wallet</h3>
              <span className="text-emerald-500 text-xs bg-emerald-500/10 px-2 py-1 rounded font-medium border border-emerald-500/20">Active</span>
            </div>

            <div className="flex items-center justify-between mb-8">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-full bg-blue-500/10 flex items-center justify-center text-blue-400 font-bold border border-blue-500/20">
                  $
                </div>
                <div>
                  <p className="font-bold text-gray-200 text-lg">SPL Token</p>
                  <p className="text-xs text-gray-500">Solana Devnet</p>
                </div>
              </div>
              <div className="text-right">
                {/* PUBLIC BAKIYE BURADA */}
                <p className="font-mono text-xl text-gray-300">{publicBalance.toFixed(2)}</p>
                <p className="text-xs text-gray-500">${publicBalance.toFixed(2)}</p>
              </div>
            </div>

            <div className="flex gap-3 mt-auto">
              <input
                type="number"
                placeholder="Amount to Shield"
                value={shieldAmount}
                onChange={(e) => setShieldAmount(e.target.value)}
                className="flex-1 bg-[#09090b] border border-gray-700 rounded-xl px-4 py-3 text-sm text-white focus:border-blue-500 outline-none transition-all placeholder:text-gray-600"
              />
              <button
                onClick={handleShield}
                disabled={loading}
                className="bg-white hover:bg-gray-200 text-black px-6 py-2 rounded-xl font-bold transition-all active:scale-95 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? "..." : "Shield 🛡️"}
              </button>
            </div>
          </div>

          {/* CARD 2: ENCRYPTED WALLET (DESTINATION) */}
          <div className="bg-[#121214] border border-gray-800 rounded-2xl p-6 relative overflow-hidden group">
            {/* Background Glow */}
            <div className="absolute -top-10 -right-10 w-40 h-40 bg-indigo-600/10 rounded-full blur-3xl -z-10 group-hover:bg-indigo-600/20 transition-all duration-700"></div>

            <div className="flex justify-between items-center mb-6">
              <h3 className="text-lg font-medium text-white">Encrypted Assets</h3>
              <span className="text-indigo-400 text-xs bg-indigo-500/10 px-2 py-1 rounded font-medium border border-indigo-500/20">Private</span>
            </div>

            <div className="flex items-center justify-between mt-4">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-full bg-indigo-500/10 flex items-center justify-center text-indigo-400 font-bold border border-indigo-500/20 group-hover:scale-110 transition-transform duration-300">
                  C
                </div>
                <div>
                  <p className="font-bold text-gray-200 text-lg">cToken</p>
                  <p className="text-xs text-gray-500">Confidential</p>
                </div>
              </div>

              <div className="flex items-center gap-6">
                <div className="text-right">
                  <p className="font-mono text-xl text-indigo-300 transition-all">
                    {showDecrypted ? realBalance : "******"}
                  </p>
                  <p className="text-xs text-gray-500">
                    {showDecrypted ? "Decrypted Balance" : "Hidden Balance"}
                  </p>
                </div>

                {/* SEND BUTTON */}
                <button
                  onClick={() => setIsTransferModalOpen(true)}
                  className="w-12 h-12 rounded-full border border-gray-700 bg-[#18181b] flex items-center justify-center hover:bg-indigo-600 hover:border-indigo-600 hover:text-white transition-all active:scale-95 text-gray-400 shadow-lg"
                  title="Send Encrypted"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 12L3.269 3.126A59.768 59.768 0 0121.485 12 59.77 59.77 0 013.27 20.876L5.999 12zm0 0h7.5" />
                  </svg>
                </button>
              </div>
            </div>

            {!isInitialized && (
              <div className="mt-6 pt-4 border-t border-gray-800">
                <p className="text-xs text-gray-500 text-center">
                  Hesabınız henüz aktif değil. <span className="text-white font-bold">Shield</span> işlemi yaparak otomatik aktifleştirebilirsiniz.
                </p>
              </div>
            )}
          </div>

        </div>
      </div>

      {/* TRANSFER MODAL */}
      {isTransferModalOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 animate-in fade-in duration-200">
          <div className="bg-[#18181b] border border-gray-700 p-8 rounded-3xl w-full max-w-md shadow-2xl relative">

            <button
              onClick={() => setIsTransferModalOpen(false)}
              className="absolute top-5 right-5 text-gray-500 hover:text-white transition-colors"
            >
              ✕
            </button>

            <div className="mb-6">
              <div className="w-12 h-12 bg-indigo-500/10 rounded-full flex items-center justify-center mb-4 text-2xl">💸</div>
              <h3 className="text-2xl font-bold text-white">Transfer</h3>
              <p className="text-sm text-gray-400">Send encrypted tokens privately.</p>
            </div>

            <div className="space-y-5">
              <div>
                <label className="text-xs text-gray-500 uppercase font-bold ml-1 mb-1 block">Recipient Address</label>
                <input
                  type="text"
                  placeholder="Wallet Public Key"
                  value={recipientInput}
                  onChange={(e) => setRecipientInput(e.target.value)}
                  className="w-full bg-black border border-gray-700 rounded-xl p-3 text-white focus:border-indigo-500 outline-none text-sm font-mono transition-colors"
                />
              </div>

              <div>
                <label className="text-xs text-gray-500 uppercase font-bold ml-1 mb-1 block">Amount</label>
                <input
                  type="number"
                  placeholder="0.00"
                  value={transferAmount}
                  onChange={(e) => setTransferAmount(e.target.value)}
                  className="w-full bg-black border border-gray-700 rounded-xl p-3 text-white focus:border-indigo-500 outline-none transition-colors"
                />
              </div>

              <button
                onClick={handleTransfer}
                disabled={loading}
                className="w-full bg-indigo-600 hover:bg-indigo-500 text-white py-3.5 rounded-xl font-bold mt-2 transition-all active:scale-95 flex justify-center items-center gap-2 shadow-lg shadow-indigo-500/20"
              >
                {loading ? <span className="animate-spin">🌀</span> : "Confirm Transfer"}
              </button>
            </div>
          </div>
        </div>
      )}

    </main>
  );
}