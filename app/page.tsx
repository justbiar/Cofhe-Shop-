"use client";
import { useState, useEffect, useCallback } from "react";
import { Connection, PublicKey } from "@solana/web3.js";
import { Program, AnchorProvider, Idl, web3 } from "@coral-xyz/anchor";
import { useAnchorWallet, useConnection } from "@solana/wallet-adapter-react";
import dynamic from "next/dynamic";

const WalletMultiButton = dynamic(
  () => import("@solana/wallet-adapter-react-ui").then((mod) => mod.WalletMultiButton),
  { ssr: false }
);

const PROGRAM_ID = new PublicKey("AcokEw5C6q6TxvucG1DkpPSYgLme1QBedSGUrjXJKURv");

// IDL (Aynı kalıyor)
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

// --- MONOCHROME SVG ICONS ---
const Icons = {
  EyeOpen: () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></svg>
  ),
  EyeClosed: () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" /><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" /><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7c.44 0 .87-.03 1.28-.09" /><line x1="2" x2="22" y1="2" y2="22" /></svg>
  ),
  Send: () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="22" x2="11" y1="2" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" /></svg>
  ),
  Coffee: () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 8h1a4 4 0 1 1 0 8h-1" /><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z" /><line x1="6" x2="6" y1="2" y2="4" /><line x1="10" x2="10" y1="2" y2="4" /><line x1="14" x2="14" y1="2" y2="4" /></svg>
  ),
  Lock: () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="18" height="11" x="3" y="11" rx="2" ry="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>
  ),
  CheckCircle: () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" /><polyline points="22 4 12 14.01 9 11.01" /></svg>
  ),
  XCircle: () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><line x1="15" x2="9" y1="9" y2="15" /><line x1="9" x2="15" y1="9" y2="15" /></svg>
  )
};

// --- RETRO WINDOW HEADER ---
const MacHeader = ({ title, onClose }: { title: string, onClose?: () => void }) => (
  <div className="h-8 bg-white border-b-2 border-black flex items-center justify-between px-2 select-none">
    <span className="text-black font-bold font-['Press_Start_2P'] text-[8px] tracking-widest uppercase truncate">{title}</span>
    {onClose && (
      <button
        onClick={onClose}
        className="w-5 h-5 bg-white border-2 border-black hover:bg-gray-200 active:scale-95 flex items-center justify-center"
      >
        <span className="text-black font-['Press_Start_2P'] text-[8px] leading-none pt-0.5">X</span>
      </button>
    )}
  </div>
);

// --- RETRO POP-UP MODAL ---
const RetroModal = ({ isOpen, onClose, title, message, type }: { isOpen: boolean, onClose: () => void, title: string, message: string, type: 'success' | 'error' }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-[#d4d4d4] w-full max-w-sm border-4 border-black shadow-[8px_8px_0px_0px_#000] animate-in zoom-in duration-150">
        <MacHeader title={title} onClose={onClose} />
        <div className="p-6 bg-white text-black flex flex-col items-center text-center">
          <div className="mb-4">
            {type === 'success' ? <Icons.CheckCircle /> : <Icons.XCircle />}
          </div>
          <p className="font-['VT323'] text-xl mb-6">{message}</p>
          <button
            onClick={onClose}
            className="px-6 py-2 bg-black text-white border-2 border-black font-['Press_Start_2P'] text-[10px] hover:bg-gray-800 active:translate-y-1 shadow-[2px_2px_0px_0px_#000] active:shadow-none"
          >
            OK
          </button>
        </div>
      </div>
    </div>
  );
};


export default function Home() {
  const wallet = useAnchorWallet();
  // const { connection } = useConnection(); // Kullanılmıyor

  const [publicBalance, setPublicBalance] = useState<number>(1000);
  const [encryptedDisplay, setEncryptedDisplay] = useState<string>("******");
  const [realBalance, setRealBalance] = useState<string>("0");
  // const [isInitialized, setIsInitialized] = useState(false); // Kullanılmıyor

  const [loading, setLoading] = useState(false);
  const [showDecrypted, setShowDecrypted] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);

  const [shieldAmount, setShieldAmount] = useState("");
  const [transferAmount, setTransferAmount] = useState("");
  const [recipientInput, setRecipientInput] = useState("");

  // Alert State
  const [alertState, setAlertState] = useState<{ isOpen: boolean, title: string, message: string, type: 'success' | 'error' }>({
    isOpen: false, title: '', message: '', type: 'success'
  });

  const showAlert = (title: string, message: string, type: 'success' | 'error') => {
    setAlertState({ isOpen: true, title, message, type });
  };

  const closeAlert = () => {
    setAlertState(prev => ({ ...prev, isOpen: false }));
  };

  useEffect(() => { setIsMounted(true); }, []);

  const getProgram = useCallback(() => {
    if (!wallet) return null;
    const customConnection = new Connection("https://api.devnet.solana.com", "confirmed");
    const provider = new AnchorProvider(customConnection, wallet, { preflightCommitment: "confirmed" });
    return new Program(IDL, PROGRAM_ID, provider);
  }, [wallet]);

  const getPda = useCallback((owner: PublicKey) => {
    return PublicKey.findProgramAddressSync(
      [Buffer.from("coffee_account"), owner.toBuffer()],
      PROGRAM_ID
    )[0];
  }, []);

  const fetchData = useCallback(async () => {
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

      // setIsInitialized(true);
      const rawBytes = Buffer.from(account.balance as number[]);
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
      // setIsInitialized(false);
      setRealBalance("0");
      setEncryptedDisplay("Inactive");
      console.log("Bu cüzdana ait bir FHE hesabı bulunamadı.");
    }
  }, [wallet?.publicKey, getProgram, getPda]);

  useEffect(() => {
    if (wallet?.publicKey) {
      fetchData();
    } else {
      setRealBalance("0");
      // setIsInitialized(false);
    }
  }, [wallet?.publicKey, fetchData]);

  const handleMint = () => {
    setLoading(true);
    setTimeout(() => {
      setPublicBalance(prev => prev + 100);
      setLoading(false);
      showAlert("Success", "Brewed 100 Coffee Tokens!", "success");
    }, 800);
  };

  const handleShield = async () => {
    if (!wallet || !shieldAmount) return showAlert("Error", "Please enter an amount.", "error");
    const amountToShield = parseInt(shieldAmount);
    if (isNaN(amountToShield) || amountToShield <= 0) return showAlert("Error", "Invalid amount.", "error");
    if (amountToShield > publicBalance) return showAlert("Error", "Insufficient public balance.", "error");

    setLoading(true);
    const devnetConn = new Connection("https://api.devnet.solana.com", "confirmed");

    try {
      const program = getProgram();
      if (!program) throw new Error("Program not found");
      const pda = getPda(wallet.publicKey);

      let currentEncryptedTotal = 0;
      try {
        // @ts-ignore
        const account = await program.account.coffeeAccount.fetch(pda);
        const rawString = Buffer.from(account.balance as number[]).toString();
        const parts = rawString.split("_");
        currentEncryptedTotal = parts.length > 1 ? parseInt(parts[parts.length - 1]) : 0;
      } catch (e) {
        console.log("Mevcut hesap bulunamadı veya bakiye henüz yok.");
      }

      const newTotal = currentEncryptedTotal + amountToShield;
      const fakeCiphertext = Buffer.from("GIZLI_BAKIYE_" + newTotal.toString());
      const builder = program.methods
        .depositToken(fakeCiphertext)
        .accounts({ coffeeAccount: pda });

      try {
        const accountInfo = await devnetConn.getAccountInfo(pda);
        if (!accountInfo) {
          const initIx = await program.methods.openShop().accounts({
            coffeeAccount: pda,
            signer: wallet.publicKey,
            systemProgram: web3.SystemProgram.programId,
          }).instruction();
          builder.preInstructions([initIx]);
        }
      } catch (fetchError) {
        console.log("RPC atlandı...");
      }

      await builder.rpc();
      setPublicBalance(prev => prev - amountToShield);
      showAlert("Success", `Shielded ${amountToShield} tokens successfully!`, "success");
      setShieldAmount("");
      fetchData();
    } catch (error) {
      console.error(error);
      showAlert("Error", "Transaction failed. Please try again.", "error");
    }
    setLoading(false);
  };

  const handleTransfer = async () => {
    if (!wallet || !recipientInput || !transferAmount) return showAlert("Error", "Please fill all fields.", "error");
    const amountToSend = parseInt(transferAmount);
    if (isNaN(amountToSend) || amountToSend <= 0) return showAlert("Error", "Invalid amount.", "error");

    setLoading(true);
    try {
      const program = getProgram();
      if (!program) throw new Error("Program not found");
      const fromPda = getPda(wallet.publicKey);
      let toPubkey: PublicKey;
      try {
        toPubkey = new PublicKey(recipientInput);
      } catch (err) {
        setLoading(false);
        return showAlert("Error", "Invalid recipient address.", "error");
      }
      const toPda = getPda(toPubkey);

      let recipientCurrentBalance = 0;
      try {
        const toAccount = await program.account.coffeeAccount.fetch(toPda);
        const rawString = Buffer.from(toAccount.balance as number[]).toString();
        const parts = rawString.split("_");
        recipientCurrentBalance = parts.length > 1 ? parseInt(parts[parts.length - 1]) : 0;
      } catch (e) { console.log("Alıcı yok."); }

      const newRecipientTotal = recipientCurrentBalance + amountToSend;
      const fakeCiphertext = Buffer.from("TRANSFER_" + newRecipientTotal.toString());
      await program.methods.transferCoffee(fakeCiphertext)
        .accounts({ fromAccount: fromPda, toAccount: toPda }).rpc();

      showAlert("Success", "Transfer completed successfully!", "success");
      setTransferAmount("");
      setRecipientInput("");
      setIsTransferModalOpen(false);
      fetchData();
    } catch (error) {
      console.error(error);
      showAlert("Error", "Transfer failed. Check recipient address.", "error");
    }
    setLoading(false);
  };

  return (
    <main className="min-h-screen bg-[#1a1a1a] text-[#d4d4d4] font-['VT323'] selection:bg-gray-700 selection:text-white">
      <style jsx global>{`
        @import url('https://fonts.googleapis.com/css2?family=Press+Start+2P&family=VT323&display=swap');
      `}</style>

      {/* --- NAVBAR --- */}
      <nav className="border-b-4 border-black bg-[#d4d4d4] sticky top-0 z-20 shadow-xl">
        <div className="max-w-6xl mx-auto px-6 h-20 flex justify-between items-center">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-black flex items-center justify-center text-white border-4 border-gray-600 shadow-[4px_4px_0px_0px_rgba(0,0,0,0.5)]">
              <Icons.Coffee />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-black font-['Press_Start_2P'] leading-tight">COFHE<br />SHOP</h1>
            </div>
          </div>
          <div className="flex gap-4">
            {isMounted && <WalletMultiButton style={{ backgroundColor: "#1a1a1a", color: "white", fontFamily: "'Press Start 2P', cursive", fontSize: "10px", border: "2px solid black", borderRadius: "0", boxShadow: "4px 4px 0px 0px #000" }} />}
          </div>
        </div>
      </nav>

      <div className="max-w-6xl mx-auto px-6 py-10">

        {/* --- HERO SECTION --- */}
        <div className="flex flex-col md:flex-row justify-between items-end mb-12 border-b-4 border-dashed border-gray-700 pb-8">
          <div>
            <div className="bg-black text-white inline-block px-2 py-1 mb-2 font-['Press_Start_2P'] text-[10px] border-2 border-white">
              GM, USER
            </div>
            <h2 className="text-4xl text-white drop-shadow-[2px_2px_0px_#000]">Manage Your <br /> Coffee Assets</h2>
          </div>

          {/* Retro Brew Button */}
          <button
            onClick={handleMint}
            disabled={loading}
            className="group relative bg-white text-black px-6 py-4 border-4 border-black shadow-[6px_6px_0px_0px_#000] active:translate-y-1 active:shadow-[2px_2px_0px_0px_#000] transition-all hover:bg-gray-200"
          >
            <div className="flex items-center gap-3 font-['Press_Start_2P'] text-xs">
              {loading ? <span className="animate-spin">⌛</span> : <Icons.Coffee />}
              BREW COFFEE (+100)
            </div>
          </button>
        </div>

        {/* --- MAIN DISPLAY: ENCRYPTED LATTE --- */}
        <div className="mb-16 bg-[#2c2c2c] border-4 border-black p-8 relative shadow-[8px_8px_0px_0px_#000]">
          <div className="absolute -top-4 left-6 bg-black text-white px-3 py-1 font-['Press_Start_2P'] text-[10px] border-2 border-white">
            ENCRYPTED VAULT
          </div>

          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-500 text-xl mb-2 font-mono uppercase tracking-widest">// Total Balance</p>
              <div className="flex items-center gap-4">
                <span className="text-7xl font-bold text-white tracking-tighter font-mono">
                  {showDecrypted ? realBalance : "****"}
                </span>
                <span className="text-2xl text-gray-400">LATTE</span>
              </div>
            </div>

            <button
              onClick={() => setShowDecrypted(!showDecrypted)}
              className="w-16 h-16 border-4 border-black bg-[#1a1a1a] hover:bg-[#3d3d3d] flex items-center justify-center text-white active:scale-95 transition-transform"
            >
              {showDecrypted ? <Icons.EyeClosed /> : <Icons.EyeOpen />}
            </button>
          </div>

          <div className="mt-6 flex items-center gap-2 text-gray-400 text-lg">
            <Icons.Lock />
            <span>Secured by FHE (Inco Network)</span>
          </div>
        </div>

        {/* --- CARDS GRID (MACOS WINDOWS) --- */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-10">

          {/* CARD 1: PUBLIC WALLET */}
          <div className="bg-[#d4d4d4] border-4 border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,0.5)] flex flex-col h-full">
            <MacHeader title="PUBLIC_WALLET.exe" />
            <div className="p-6 flex-1 flex flex-col bg-white text-black">

              <div className="flex justify-between items-start mb-6 border-b-2 border-black pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-black border-2 border-black flex items-center justify-center text-white font-bold text-xl shadow-[2px_2px_0px_0px_#000]">$</div>
                  <div>
                    <p className="font-bold text-lg leading-none">SPL TOKEN</p>
                    <p className="text-sm text-gray-600 font-mono">Solana Devnet</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-2xl font-bold">{publicBalance}</p>
                </div>
              </div>

              <div className="mt-auto flex gap-2">
                <input
                  type="number"
                  placeholder="QTY"
                  value={shieldAmount}
                  onChange={(e) => setShieldAmount(e.target.value)}
                  className="w-24 bg-[#ececec] border-2 border-black p-2 font-mono text-lg focus:outline-none focus:bg-white"
                />
                <button
                  onClick={handleShield}
                  disabled={loading}
                  className="flex-1 bg-black text-white border-2 border-black hover:bg-gray-800 active:bg-gray-900 font-['Press_Start_2P'] text-[10px] py-3 shadow-[4px_4px_0px_0px_#9ca3af] active:shadow-none active:translate-x-1 active:translate-y-1 transition-all"
                >
                  {loading ? "PROCESSING..." : "SHIELD >"}
                </button>
              </div>
            </div>
          </div>

          {/* CARD 2: ENCRYPTED WALLET */}
          <div className="bg-[#d4d4d4] border-4 border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,0.5)] flex flex-col h-full">
            <MacHeader title="FHE_ASSETS.dmg" />
            <div className="p-6 flex-1 flex flex-col bg-[#2c2c2c] text-white relative overflow-hidden">
              {/* Scanlines Effect */}
              <div className="absolute inset-0 bg-[linear-gradient(rgba(18,16,16,0)_50%,rgba(0,0,0,0.25)_50%)] z-0 bg-[length:100%_2px] pointer-events-none opacity-50"></div>

              <div className="relative z-10 flex justify-between items-start mb-6 border-b-2 border-gray-600 pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-white border-2 border-black flex items-center justify-center text-black font-bold text-xl shadow-[2px_2px_0px_0px_#000]">C</div>
                  <div>
                    <p className="font-bold text-lg leading-none">cTOKEN</p>
                    <p className="text-sm opacity-70 font-mono">Confidential</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-2xl font-bold font-mono">
                    {showDecrypted ? realBalance : "******"}
                  </p>
                </div>
              </div>

              <div className="mt-auto relative z-10">
                <button
                  onClick={() => setIsTransferModalOpen(true)}
                  className="w-full bg-white text-black border-2 border-black font-['Press_Start_2P'] text-[10px] py-4 hover:bg-gray-200 active:translate-y-1 shadow-[4px_4px_0px_0px_#000] active:shadow-none transition-all flex justify-center items-center gap-2"
                >
                  <Icons.Send />
                  INITIATE TRANSFER
                </button>
              </div>

            </div>
          </div>

        </div>
      </div>

      {/* --- RETRO TRANSFER MODAL --- */}
      {isTransferModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-[#d4d4d4] w-full max-w-md border-4 border-black shadow-[12px_12px_0px_0px_#000] animate-in zoom-in duration-200">

            <MacHeader title="SECURE_TRANSFER" onClose={() => setIsTransferModalOpen(false)} />

            <div className="p-8 bg-white text-black">
              <div className="flex justify-center mb-6">
                <div className="w-16 h-16 bg-black border-4 border-black flex items-center justify-center text-white shadow-[4px_4px_0px_0px_#000]">
                  <Icons.Send />
                </div>
              </div>

              <div className="space-y-4 font-['VT323'] text-xl">
                <div>
                  <label className="block text-sm font-bold mb-1 uppercase tracking-wide font-['Press_Start_2P']">Recipient Address</label>
                  <input
                    type="text"
                    placeholder="Wallet Public Key..."
                    value={recipientInput}
                    onChange={(e) => setRecipientInput(e.target.value)}
                    className="w-full bg-[#ececec] border-2 border-black p-3 focus:outline-none focus:bg-white font-mono text-sm"
                  />
                </div>

                <div>
                  <label className="block text-sm font-bold mb-1 uppercase tracking-wide font-['Press_Start_2P']">Amount</label>
                  <input
                    type="number"
                    placeholder="0.00"
                    value={transferAmount}
                    onChange={(e) => setTransferAmount(e.target.value)}
                    className="w-full bg-[#ececec] border-2 border-black p-3 focus:outline-none focus:bg-white font-mono text-sm"
                  />
                </div>

                <div className="pt-4 flex gap-4">
                  <button
                    onClick={() => setIsTransferModalOpen(false)}
                    className="flex-1 bg-gray-300 text-black border-2 border-black font-['Press_Start_2P'] text-[10px] py-3 hover:bg-gray-400 active:translate-y-1 shadow-[4px_4px_0px_0px_#000] active:shadow-none"
                  >
                    CANCEL
                  </button>
                  <button
                    onClick={handleTransfer}
                    disabled={loading}
                    className="flex-1 bg-black text-white border-2 border-black font-['Press_Start_2P'] text-[10px] py-3 hover:bg-gray-800 active:translate-y-1 shadow-[4px_4px_0px_0px_#000] active:shadow-none"
                  >
                    {loading ? "SENDING..." : "CONFIRM"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* --- RETRO POP-UP ALERT --- */}
      <RetroModal
        isOpen={alertState.isOpen}
        onClose={closeAlert}
        title={alertState.title}
        message={alertState.message}
        type={alertState.type}
      />
    </main>
  );
}