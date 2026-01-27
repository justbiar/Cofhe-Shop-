"use client";
import { useState, useEffect, useCallback } from "react";
import { Connection, PublicKey } from "@solana/web3.js";
import { Program, AnchorProvider, Idl, web3, BN } from "@coral-xyz/anchor";
import { useAnchorWallet, useWallet } from "@solana/wallet-adapter-react";
import { getAssociatedTokenAddress, TOKEN_PROGRAM_ID } from "@solana/spl-token";
import dynamic from "next/dynamic";
import { Buffer } from 'buffer';

const WalletMultiButton = dynamic(
  () => import("@solana/wallet-adapter-react-ui").then((mod) => mod.WalletMultiButton),
  { ssr: false }
);


const PROGRAM_ID = new PublicKey("J19Dv92y7Sx92himoXthpNjHSraAUyZsn9ML8s55gVnY"); // program id buraya yazcaksın
const COFFEE_TOKEN_MINT = new PublicKey("3Hwid3mSAwYed7LsudiBj39jBDaRJcHn4EzBcHgMxsw3"); // token adresini buraya yazcaksın



const IDL: any = {
  "version": "0.1.0",
  "name": "cofhe",
  "instructions": [
    {
      "name": "brewCoffee",
      "accounts": [
        { "name": "mint", "isMut": true, "isSigner": false },
        { "name": "userTokenAccount", "isMut": true, "isSigner": false },
        { "name": "programAuthority", "isMut": false, "isSigner": false },
        { "name": "signer", "isMut": true, "isSigner": true },
        { "name": "tokenProgram", "isMut": false, "isSigner": false },
        { "name": "associatedTokenProgram", "isMut": false, "isSigner": false },
        { "name": "systemProgram", "isMut": false, "isSigner": false }
      ],
      "args": []
    },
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
        { "name": "coffeeAccount", "isMut": true, "isSigner": false },
        { "name": "mint", "isMut": true, "isSigner": false },
        { "name": "userTokenAccount", "isMut": true, "isSigner": false },
        { "name": "signer", "isMut": true, "isSigner": true },
        { "name": "tokenProgram", "isMut": false, "isSigner": false }
      ],
      "args": [
        { "name": "amount", "type": "u64" },
        { "name": "ciphertext", "type": "bytes" }
      ]
    },
    {
      "name": "transferCoffee",
      "accounts": [
        { "name": "fromAccount", "isMut": true, "isSigner": false },
        { "name": "toAccount", "isMut": true, "isSigner": false },
        { "name": "toWallet", "isMut": false, "isSigner": false },
        { "name": "signer", "isMut": true, "isSigner": true },
        { "name": "systemProgram", "isMut": false, "isSigner": false }
      ],
      "args": [
        { "name": "fromCiphertext", "type": "bytes" },
        { "name": "toCiphertext", "type": "bytes" }
      ]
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


const Icons = {
  EyeOpen: () => (<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></svg>),
  EyeClosed: () => (<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" /><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" /><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7c.44 0 .87-.03 1.28-.09" /><line x1="2" x2="22" y1="2" y2="22" /></svg>),
  Send: () => (<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="22" x2="11" y1="2" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" /></svg>),
  Coffee: () => (<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 8h1a4 4 0 1 1 0 8h-1" /><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z" /><line x1="6" x2="6" y1="2" y2="4" /><line x1="10" x2="10" y1="2" y2="4" /><line x1="14" x2="14" y1="2" y2="4" /></svg>),
  Lock: () => (<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="18" height="11" x="3" y="11" rx="2" ry="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>),
  CheckCircle: () => (<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" /><polyline points="22 4 12 14.01 9 11.01" /></svg>),
  XCircle: () => (<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><line x1="15" x2="9" y1="9" y2="15" /><line x1="9" x2="15" y1="9" y2="15" /></svg>)
};


const MacHeader = ({ title, onClose }: { title: string, onClose?: () => void }) => (
  <div className="h-8 bg-white border-b-2 border-black flex items-center justify-between px-2 select-none">
    <span className="text-black font-bold font-['Press_Start_2P'] text-[8px] tracking-widest uppercase truncate">{title}</span>
    {onClose && (
      <button onClick={onClose} className="w-5 h-5 bg-white border-2 border-black hover:bg-gray-200 active:scale-95 flex items-center justify-center">
        <span className="text-black font-['Press_Start_2P'] text-[8px] leading-none pt-0.5">X</span>
      </button>
    )}
  </div>
);

const RetroModal = ({ isOpen, onClose, title, message, type, tx }: { isOpen: boolean, onClose: () => void, title: string, message: string, type: 'success' | 'error', tx?: string }) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-[#d4d4d4] w-full max-w-sm border-4 border-black shadow-[8px_8px_0px_0px_#000] animate-in zoom-in duration-150">
        <MacHeader title={title} onClose={onClose} />
        <div className="p-6 bg-white text-black flex flex-col items-center text-center">
          <div className="mb-4">{type === 'success' ? <Icons.CheckCircle /> : <Icons.XCircle />}</div>
          <p className="font-['VT323'] text-xl mb-6">{message}</p>
          {tx && (
            <a href={`https://explorer.solana.com/tx/${tx}?cluster=devnet`} target="_blank" className="mb-4 text-xs underline font-mono text-blue-600">
              Explorer Linki
            </a>
          )}
          <button onClick={onClose} className="px-6 py-2 bg-black text-white border-2 border-black font-['Press_Start_2P'] text-[10px] hover:bg-gray-800 active:translate-y-1 shadow-[2px_2px_0px_0px_#000] active:shadow-none">OK</button>
        </div>
      </div>
    </div>
  );
};

export default function Home() {
  const wallet = useAnchorWallet();
  const { publicKey } = useWallet();

  const [publicBalance, setPublicBalance] = useState<number>(0);
  const [encryptedDisplay, setEncryptedDisplay] = useState<string>("******");
  const [realBalance, setRealBalance] = useState<string>("0");
  const [loading, setLoading] = useState(false);
  const [showDecrypted, setShowDecrypted] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [shieldAmount, setShieldAmount] = useState("");
  const [transferAmount, setTransferAmount] = useState("");
  const [recipientInput, setRecipientInput] = useState("");

  const [alertState, setAlertState] = useState<{ isOpen: boolean, title: string, message: string, type: 'success' | 'error', tx?: string }>({
    isOpen: false, title: '', message: '', type: 'success'
  });

  const showAlert = (title: string, message: string, type: 'success' | 'error', tx?: string) => {
    setAlertState({ isOpen: true, title, message, type, tx });
  };
  const closeAlert = () => setAlertState(prev => ({ ...prev, isOpen: false }));

  useEffect(() => { setIsMounted(true); }, []);

  // --- RPC BAĞLANTISI ---
  const getRobustConnection = () => {
    const apiKey = process.env.NEXT_PUBLIC_HELIUS_API_KEY;
    const url = apiKey ? `https://devnet.helius-rpc.com/?api-key=${apiKey}` : "https://api.devnet.solana.com";
    return new Connection(url, { commitment: "confirmed", confirmTransactionInitialTimeout: 60000 });
  };

  const getProgram = useCallback(() => {
    if (!wallet) return null;
    const connection = getRobustConnection();
    const provider = new AnchorProvider(connection, wallet, { preflightCommitment: "confirmed" });
    return new Program(IDL, PROGRAM_ID, provider);
  }, [wallet]);

  const getPda = useCallback((owner: PublicKey) => {
    return PublicKey.findProgramAddressSync([Buffer.from("coffee_account"), owner.toBuffer()], PROGRAM_ID)[0];
  }, []);

  const fetchData = useCallback(async () => {
    if (!wallet?.publicKey) return;
    const connection = getRobustConnection();


    try {
      const ata = await getAssociatedTokenAddress(COFFEE_TOKEN_MINT, wallet.publicKey);
      const bal = await connection.getTokenAccountBalance(ata);
      setPublicBalance(bal.value.uiAmount || 0);
    } catch (e) { setPublicBalance(0); }


    const program = getProgram();
    if (!program) return;
    try {
      const pda = getPda(wallet.publicKey);

      const account = await program.account.coffeeAccount.fetch(pda);
      const rawBytes = Buffer.from(account.balance as number[]);
      const rawString = rawBytes.toString();
      if (rawString.length > 0) {
        setEncryptedDisplay(rawBytes.toString("base64").substring(0, 8) + "...");
        const parts = rawString.split("_");
        setRealBalance(parts.length > 1 ? parts[parts.length - 1] : "0");
      }
    } catch (e) {
      setRealBalance("0");
      setEncryptedDisplay("Inactive");
    }
  }, [wallet?.publicKey, getProgram, getPda]);

  useEffect(() => {
    if (wallet?.publicKey) { fetchData(); const interval = setInterval(fetchData, 10000); return () => clearInterval(interval); }
  }, [wallet?.publicKey, fetchData]);


  const handleMint = async () => {
    if (!wallet || !publicKey) return showAlert("Error", "Cüzdanı Bağla!", "error");
    setLoading(true);
    try {
      const program = getProgram();
      if (!program) throw new Error("Program Hatası");


      const [authorityPda] = PublicKey.findProgramAddressSync([Buffer.from("authority")], PROGRAM_ID);
      const userAta = await getAssociatedTokenAddress(COFFEE_TOKEN_MINT, publicKey);


      const tx = await program.methods
        .brewCoffee()
        .accounts({
          mint: COFFEE_TOKEN_MINT,
          userTokenAccount: userAta,
          programAuthority: authorityPda,
          signer: publicKey,
        })
        .rpc();

      showAlert("Success", "100 Taze Kahve Hesabına Geldi! ☕", "success", tx);
      fetchData();
    } catch (err: any) {
      console.error(err);
      showAlert("Error", "Mint Başarısız: " + err.message, "error");
    } finally { setLoading(false); }
  };


  const handleShield = async () => {
    if (!wallet || !publicKey || !shieldAmount) return;
    const amount = parseInt(shieldAmount);
    if (isNaN(amount) || amount <= 0) return showAlert("Error", "Geçersiz Miktar", "error");
    if (amount > publicBalance) return showAlert("Error", "Yetersiz Bakiye", "error");

    setLoading(true);
    try {
      const program = getProgram();
      if (!program) throw new Error("Program yok");

      const pda = getPda(publicKey);
      const userAta = await getAssociatedTokenAddress(COFFEE_TOKEN_MINT, publicKey);
      const connection = getRobustConnection();


      let currentBal = 0;
      try {

        const acc = await program.account.coffeeAccount.fetch(pda);

        const parts = Buffer.from(acc.balance).toString().split("_");
        currentBal = parts.length > 1 ? parseInt(parts[parts.length - 1]) : 0;
      } catch (e) { }

      const newTotal = currentBal + amount;

      const fakeCiphertext = Buffer.from("GIZLI_BAKIYE_" + newTotal.toString());

      const builder = program.methods
        .depositToken(new BN(amount * Math.pow(10, 9)), fakeCiphertext)
        .accounts({
          coffeeAccount: pda,
          mint: COFFEE_TOKEN_MINT,
          userTokenAccount: userAta,
          signer: publicKey,
          tokenProgram: TOKEN_PROGRAM_ID
        });


      const accInfo = await connection.getAccountInfo(pda);
      if (!accInfo) {
        const initIx = await program.methods.openShop().accounts({
          coffeeAccount: pda, signer: publicKey, systemProgram: web3.SystemProgram.programId
        }).instruction();
        builder.preInstructions([initIx]);
      }

      const tx = await builder.rpc();
      showAlert("Success", `${amount} Token Gizlendi!`, "success", tx);
      setShieldAmount("");
      fetchData();
    } catch (error: any) {
      console.error(error);
      showAlert("Error", "Shield Hatası: " + error.message, "error");
    } finally { setLoading(false); }
  };


  const handleTransfer = async () => {
    if (!wallet || !recipientInput || !transferAmount) return;
    const amount = parseInt(transferAmount);


    const currentMyBalance = parseInt(realBalance);
    if (amount > currentMyBalance) return showAlert("Error", "Yetersiz Gizli Bakiye!", "error");

    setLoading(true);
    try {
      const program = getProgram();
      if (!program) throw new Error("Program yok");

      const fromPda = getPda(wallet.publicKey);
      const toPubkey = new PublicKey(recipientInput);
      const toPda = getPda(toPubkey);


      let recipientBal = 0;
      try {

        const parts = Buffer.from(acc.balance).toString().split("_");
        recipientBal = parts.length > 1 ? parseInt(parts[parts.length - 1]) : 0;
      } catch (e) {

      }


      const myNewBalance = currentMyBalance - amount;
      const recipientNewBalance = recipientBal + amount;


      const fromCiphertext = Buffer.from("TRANSFER_OUT_" + myNewBalance.toString());
      const toCiphertext = Buffer.from("TRANSFER_IN_" + recipientNewBalance.toString());


      const tx = await program.methods.transferCoffee(fromCiphertext, toCiphertext)
        .accounts({
          fromAccount: fromPda,
          toAccount: toPda,
          toWallet: toPubkey,
          signer: wallet.publicKey,
          systemProgram: web3.SystemProgram.programId
        })
        .rpc();

      showAlert("Success", "Gizli Transfer Tamam!", "success", tx);
      setIsTransferModalOpen(false);
      setTransferAmount("");
      setRecipientInput("");
      fetchData(); // Ekranı güncelle
    } catch (error: any) {
      console.error(error);
      showAlert("Error", "Transfer Hatası: " + error.message, "error");
    } finally { setLoading(false); }
  };

  return (
    <main className="min-h-screen bg-[#1a1a1a] text-[#d4d4d4] font-['VT323'] selection:bg-gray-700 selection:text-white">
      <style jsx global>{` @import url('https://fonts.googleapis.com/css2?family=Press+Start+2P&family=VT323&display=swap'); `}</style>

      {/* NAVBAR */}
      <nav className="border-b-4 border-black bg-[#d4d4d4] sticky top-0 z-20 shadow-xl">
        <div className="max-w-6xl mx-auto px-6 h-20 flex justify-between items-center">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-black flex items-center justify-center text-white border-4 border-gray-600 shadow-[4px_4px_0px_0px_rgba(0,0,0,0.5)]"><Icons.Coffee /></div>
            <h1 className="text-xl font-bold tracking-tight text-black font-['Press_Start_2P'] leading-tight">COFHE<br />SHOP</h1>
          </div>
          <div className="flex gap-4">{isMounted && <WalletMultiButton style={{ backgroundColor: "#1a1a1a", color: "white", fontFamily: "'Press Start 2P', cursive", fontSize: "10px", border: "2px solid black", borderRadius: "0", boxShadow: "4px 4px 0px 0px #000" }} />}</div>
        </div>
      </nav>

      <div className="max-w-6xl mx-auto px-6 py-10">
        {/* HERO */}
        <div className="flex flex-col md:flex-row justify-between items-end mb-12 border-b-4 border-dashed border-gray-700 pb-8">
          <div>
            <div className="bg-black text-white inline-block px-2 py-1 mb-2 font-['Press_Start_2P'] text-[10px] border-2 border-white">GM, USER</div>
            <h2 className="text-4xl text-white drop-shadow-[2px_2px_0px_#000]">Manage Your <br /> Coffee Assets</h2>
          </div>
          <button onClick={handleMint} disabled={loading} className="group relative bg-white text-black px-6 py-4 border-4 border-black shadow-[6px_6px_0px_0px_#000] active:translate-y-1 active:shadow-[2px_2px_0px_0px_#000] transition-all hover:bg-gray-200">
            <div className="flex items-center gap-3 font-['Press_Start_2P'] text-xs">{loading ? <span className="animate-spin">⌛</span> : <Icons.Coffee />} BREW COFFEE (+100)</div>
          </button>
        </div>

        {/* VAULT */}
        <div className="mb-16 bg-[#2c2c2c] border-4 border-black p-8 relative shadow-[8px_8px_0px_0px_#000]">
          <div className="absolute -top-4 left-6 bg-black text-white px-3 py-1 font-['Press_Start_2P'] text-[10px] border-2 border-white">ENCRYPTED VAULT</div>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-500 text-xl mb-2 font-mono uppercase tracking-widest">// Total Balance</p>
              <div className="flex items-center gap-4"><span className="text-7xl font-bold text-white tracking-tighter font-mono">{showDecrypted ? realBalance : "****"}</span><span className="text-2xl text-gray-400">LATTE</span></div>
            </div>
            <button onClick={() => setShowDecrypted(!showDecrypted)} className="w-16 h-16 border-4 border-black bg-[#1a1a1a] hover:bg-[#3d3d3d] flex items-center justify-center text-white active:scale-95 transition-transform">{showDecrypted ? <Icons.EyeClosed /> : <Icons.EyeOpen />}</button>
          </div>
          <div className="mt-6 flex items-center gap-2 text-gray-400 text-lg"><Icons.Lock /><span>Secured by FHE (Inco Network)</span></div>
        </div>

        {/* PANELS */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
          <div className="bg-[#d4d4d4] border-4 border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,0.5)] flex flex-col h-full">
            <MacHeader title="PUBLIC_WALLET.exe" />
            <div className="p-6 flex-1 flex flex-col bg-white text-black">
              <div className="flex justify-between items-start mb-6 border-b-2 border-black pb-4">
                <div className="flex items-center gap-3"><div className="w-10 h-10 bg-black border-2 border-black flex items-center justify-center text-white font-bold text-xl shadow-[2px_2px_0px_0px_#000]">$</div><div><p className="font-bold text-lg leading-none">SPL TOKEN</p><p className="text-sm text-gray-600 font-mono">Solana Devnet</p></div></div>
                <div className="text-right"><p className="text-2xl font-bold">{publicBalance}</p></div>
              </div>
              <div className="mt-auto flex gap-2">
                <input type="number" placeholder="QTY" value={shieldAmount} onChange={(e) => setShieldAmount(e.target.value)} className="w-24 bg-[#ececec] border-2 border-black p-2 font-mono text-lg focus:outline-none focus:bg-white" />
                <button onClick={handleShield} disabled={loading} className="flex-1 bg-black text-white border-2 border-black hover:bg-gray-800 active:bg-gray-900 font-['Press_Start_2P'] text-[10px] py-3 shadow-[4px_4px_0px_0px_#9ca3af] active:shadow-none active:translate-x-1 active:translate-y-1 transition-all">{loading ? "PROCESSING..." : "SHIELD >"}</button>
              </div>
            </div>
          </div>

          <div className="bg-[#d4d4d4] border-4 border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,0.5)] flex flex-col h-full">
            <MacHeader title="FHE_ASSETS.dmg" />
            <div className="p-6 flex-1 flex flex-col bg-[#2c2c2c] text-white relative overflow-hidden">
              <div className="absolute inset-0 bg-[linear-gradient(rgba(18,16,16,0)_50%,rgba(0,0,0,0.25)_50%)] z-0 bg-[length:100%_2px] pointer-events-none opacity-50"></div>
              <div className="relative z-10 flex justify-between items-start mb-6 border-b-2 border-gray-600 pb-4">
                <div className="flex items-center gap-3"><div className="w-10 h-10 bg-white border-2 border-black flex items-center justify-center text-black font-bold text-xl shadow-[2px_2px_0px_0px_#000]">C</div><div><p className="font-bold text-lg leading-none">cTOKEN</p><p className="text-sm opacity-70 font-mono">Confidential</p></div></div>
                <div className="text-right"><p className="text-2xl font-bold font-mono">{showDecrypted ? realBalance : "******"}</p></div>
              </div>
              <div className="mt-auto relative z-10"><button onClick={() => setIsTransferModalOpen(true)} className="w-full bg-white text-black border-2 border-black font-['Press_Start_2P'] text-[10px] py-4 hover:bg-gray-200 active:translate-y-1 shadow-[4px_4px_0px_0px_#000] active:shadow-none transition-all flex justify-center items-center gap-2"><Icons.Send /> INITIATE TRANSFER</button></div>
            </div>
          </div>
        </div>
      </div>

      {/* MODALS */}
      {isTransferModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-[#d4d4d4] w-full max-w-md border-4 border-black shadow-[12px_12px_0px_0px_#000] animate-in zoom-in duration-200">
            <MacHeader title="SECURE_TRANSFER" onClose={() => setIsTransferModalOpen(false)} />
            <div className="p-8 bg-white text-black">
              <div className="flex justify-center mb-6"><div className="w-16 h-16 bg-black border-4 border-black flex items-center justify-center text-white shadow-[4px_4px_0px_0px_#000]"><Icons.Send /></div></div>
              <div className="space-y-4 font-['VT323'] text-xl">
                <div><label className="block text-sm font-bold mb-1 uppercase tracking-wide font-['Press_Start_2P']">Recipient</label><input type="text" placeholder="Wallet Public Key..." value={recipientInput} onChange={(e) => setRecipientInput(e.target.value)} className="w-full bg-[#ececec] border-2 border-black p-3 focus:outline-none focus:bg-white font-mono text-sm" /></div>
                <div><label className="block text-sm font-bold mb-1 uppercase tracking-wide font-['Press_Start_2P']">Amount</label><input type="number" placeholder="0.00" value={transferAmount} onChange={(e) => setTransferAmount(e.target.value)} className="w-full bg-[#ececec] border-2 border-black p-3 focus:outline-none focus:bg-white font-mono text-sm" /></div>
                <div className="pt-4 flex gap-4">
                  <button onClick={() => setIsTransferModalOpen(false)} className="flex-1 bg-gray-300 text-black border-2 border-black font-['Press_Start_2P'] text-[10px] py-3 hover:bg-gray-400 active:translate-y-1 shadow-[4px_4px_0px_0px_#000] active:shadow-none">CANCEL</button>
                  <button onClick={handleTransfer} disabled={loading} className="flex-1 bg-black text-white border-2 border-black font-['Press_Start_2P'] text-[10px] py-3 hover:bg-gray-800 active:translate-y-1 shadow-[4px_4px_0px_0px_#000] active:shadow-none">{loading ? "SENDING..." : "CONFIRM"}</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      <RetroModal isOpen={alertState.isOpen} onClose={closeAlert} title={alertState.title} message={alertState.message} type={alertState.type} tx={alertState.tx} />
    </main>
  );
}