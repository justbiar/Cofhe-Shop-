"use client";
import { useState, useEffect, useCallback } from "react";
import { Connection, PublicKey, Transaction } from "@solana/web3.js";
import { Program, AnchorProvider, Idl, web3, BN } from "@coral-xyz/anchor";
import { useAnchorWallet, useWallet } from "@solana/wallet-adapter-react";
import { getAssociatedTokenAddress, TOKEN_PROGRAM_ID, createBurnInstruction, createAssociatedTokenAccountInstruction, ASSOCIATED_TOKEN_PROGRAM_ID } from "@solana/spl-token";
import dynamic from "next/dynamic";
import { Buffer } from 'buffer';

// Use Helius RPC from env or fallback to public devnet
const RPC_URL = process.env.NEXT_PUBLIC_RPC_URL || "https://api.devnet.solana.com";

const DEVNET_CONNECTION = new Connection(RPC_URL, {
  commitment: "confirmed",
  confirmTransactionInitialTimeout: 120000,
});

const sendTxWithTimeout = async (
  sendFn: () => Promise<string>,
  timeoutMs: number = 30000,
  label: string = "TX"
): Promise<string> => {
  return Promise.race([
    sendFn(),
    new Promise<string>((_, reject) => 
      setTimeout(() => reject(new Error(label + " timeout (" + (timeoutMs/1000) + "s)")), timeoutMs)
    )
  ]);
};

let encryptValue: any = null;
let attestedDecrypt: any = null;
let sdkLoaded = false;

const loadIncoSDK = async () => {
  if (sdkLoaded) return;
  sdkLoaded = true;
  
  try {
    const incoSdk = await import("@inco/solana-sdk/encryption");
    encryptValue = incoSdk.encryptValue;
    console.log("[Inco SDK] Encryption loaded");
  } catch (error) {
    console.warn("[Inco SDK] Encryption fallback", error);
    encryptValue = null;
  }

  try {
    const incoDecrypt = await import("@inco/solana-sdk/attested-decrypt");
    attestedDecrypt = incoDecrypt.decrypt;
    console.log("[Inco SDK] Decryption loaded");
  } catch (error) {
    console.warn("[Inco SDK] Decryption fallback", error);
    attestedDecrypt = null;
  }
};

const encrypt64 = async (value: bigint): Promise<string> => {
  await loadIncoSDK();
  
  try {
    if (encryptValue) {
      const encrypted = await encryptValue(value);
      return encrypted;
    } else {
      throw new Error("SDK not loaded");
    }
  } catch (error) {
    const buffer = Buffer.alloc(16);
    buffer.writeBigUInt64BE(value, 8);
    return buffer.toString('hex');
  }
};

const WalletMultiButton = dynamic(
  () => import("@solana/wallet-adapter-react-ui").then((mod) => mod.WalletMultiButton),
  { ssr: false }
);

const PROGRAM_ID = new PublicKey("GCMPUNEvAR8WgaR9hsPiTrpMbiAZ1w2WgarxM8Rs7cyk");
const COFFEE_TOKEN_MINT = new PublicKey("6P7sHwSGGGGzqvU9vJFfrhmjvqet4GLXFdaaeaXmXN83");
const INCO_LIGHTNING_ID = new PublicKey("5sjEbPiqgZrYwR31ahR6Uk9wf5awoX61YGg7jExQSwaj");

function getAllowancePda(handle: bigint, allowedAddress: PublicKey): [PublicKey, number] {
  const handleBuffer = Buffer.alloc(16);
  let h = handle;
  for (let i = 0; i < 16; i++) {
    handleBuffer[i] = Number(h & BigInt(0xff));
    h = h >> BigInt(8);
  }
  return PublicKey.findProgramAddressSync(
    [handleBuffer, allowedAddress.toBuffer()],
    INCO_LIGHTNING_ID
  );
}

function extractHandleFromAccountData(data: Buffer): bigint {
  const amountOffset = 8 + 32;
  const amountBytes = data.slice(amountOffset, amountOffset + 16);
  let handle = BigInt(0);
  for (let i = 15; i >= 0; i--) {
    handle = handle * BigInt(256) + BigInt(amountBytes[i]);
  }
  return handle;
}

const IDL: any = {
  version: "0.1.0",
  name: "cofhe",
  instructions: [
    {
      name: "brewCoffee",
      accounts: [
        { name: "mint", isMut: true, isSigner: false },
        { name: "userTokenAccount", isMut: true, isSigner: false },
        { name: "programAuthority", isMut: false, isSigner: false },
        { name: "signer", isMut: true, isSigner: true },
        { name: "tokenProgram", isMut: false, isSigner: false },
        { name: "associatedTokenProgram", isMut: false, isSigner: false },
        { name: "systemProgram", isMut: false, isSigner: false }
      ],
      args: []
    },
    {
      name: "initializeAccount",
      accounts: [
        { name: "coffeeAccount", isMut: true, isSigner: false },
        { name: "owner", isMut: false, isSigner: false },
        { name: "payer", isMut: true, isSigner: true },
        { name: "incoLightningProgram", isMut: false, isSigner: false },
        { name: "systemProgram", isMut: false, isSigner: false }
      ],
      args: []
    },
    {
      name: "shield",
      accounts: [
        { name: "coffeeAccount", isMut: true, isSigner: false },
        { name: "mint", isMut: true, isSigner: false },
        { name: "userTokenAccount", isMut: true, isSigner: false },
        { name: "authority", isMut: true, isSigner: true },
        { name: "incoLightningProgram", isMut: false, isSigner: false },
        { name: "tokenProgram", isMut: false, isSigner: false },
        { name: "systemProgram", isMut: false, isSigner: false }
      ],
      args: [
        { name: "ciphertext", type: "bytes" },
        { name: "inputType", type: "u8" },
        { name: "publicAmount", type: "u64" }
      ]
    },
    {
      name: "transfer",
      accounts: [
        { name: "source", isMut: true, isSigner: false },
        { name: "destination", isMut: true, isSigner: false },
        { name: "authority", isMut: true, isSigner: true },
        { name: "incoLightningProgram", isMut: false, isSigner: false },
        { name: "systemProgram", isMut: false, isSigner: false }
      ],
      args: [
        { name: "ciphertext", type: "bytes" },
        { name: "inputType", type: "u8" }
      ]
    },
    {
      name: "grantDecryptAccess",
      accounts: [
        { name: "coffeeAccount", isMut: false, isSigner: false },
        { name: "authority", isMut: true, isSigner: true },
        { name: "incoLightningProgram", isMut: false, isSigner: false },
        { name: "systemProgram", isMut: false, isSigner: false }
      ],
      args: []
    }
  ],
  accounts: [
    {
      name: "CoffeeAccount",
      type: {
        kind: "struct",
        fields: [
          { name: "owner", type: "publicKey" },
          { name: "amount", type: "u128" },
          { name: "state", type: "u8" }
        ]
      }
    }
  ]
};

const Icons = {
  EyeOpen: () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  ),
  EyeClosed: () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
      <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
      <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7c.44 0 .87-.03 1.28-.09" />
      <line x1="2" x2="22" y1="2" y2="22" />
    </svg>
  ),
  Send: () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="22" x2="11" y1="2" y2="13" />
      <polygon points="22 2 15 22 11 13 2 9 22 2" />
    </svg>
  ),
  Coffee: () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17 8h1a4 4 0 1 1 0 8h-1" />
      <path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z" />
      <line x1="6" x2="6" y1="2" y2="4" />
      <line x1="10" x2="10" y1="2" y2="4" />
      <line x1="14" x2="14" y1="2" y2="4" />
    </svg>
  ),
  Lock: () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  ),
  CheckCircle: () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
      <polyline points="22 4 12 14.01 9 11.01" />
    </svg>
  ),
  XCircle: () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <line x1="15" x2="9" y1="9" y2="15" />
      <line x1="9" x2="15" y1="9" y2="15" />
    </svg>
  )
};

const MacHeader = ({ title, onClose }: { title: string; onClose?: () => void }) => (
  <div className="h-8 bg-white border-b-2 border-black flex items-center justify-between px-2 select-none">
    <span className="text-black font-bold font-['Press_Start_2P'] text-[8px] tracking-widest uppercase truncate">
      {title}
    </span>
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

const RetroModal = ({
  isOpen,
  onClose,
  title,
  message,
  type,
  tx
}: {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  message: string;
  type: "success" | "error";
  tx?: string;
}) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-[#d4d4d4] w-full max-w-sm border-4 border-black shadow-[8px_8px_0px_0px_#000] animate-in zoom-in duration-150">
        <MacHeader title={title} onClose={onClose} />
        <div className="p-6 bg-white text-black flex flex-col items-center text-center">
          <div className="mb-4">
            {type === "success" ? <Icons.CheckCircle /> : <Icons.XCircle />}
          </div>
          <p className="font-['VT323'] text-xl mb-6">{message}</p>
          {tx && (
            <a
              href={"https://explorer.solana.com/tx/" + tx + "?cluster=devnet"}
              target="_blank"
              className="mb-4 text-xs underline font-mono text-blue-600"
            >
              View on Explorer
            </a>
          )}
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

// Intro/Onboarding Screen Component
const IntroScreen = ({ onEnter, lang, onChangeLang }: { onEnter: () => void; lang: 'en' | 'tr' | 'zh'; onChangeLang: (l: 'en'|'tr'|'zh') => void }) => {
  const [currentSlide, setCurrentSlide] = useState(0);
  const [introGifError, setIntroGifError] = useState(false);
  const [introMedia, setIntroMedia] = useState<null | { type: 'video' | 'img'; src: string }>(null);

  // Ensure we gracefully fall back if the GIF is missing in /public
  useEffect(() => {
    let cancelled = false;
    // Prefer transparent formats if present; fallback to GIF.
    const candidates: { type: 'video' | 'img'; src: string }[] = [
      { type: 'video', src: '/coffee.webm' },
      { type: 'img', src: '/coffee.apng' },
      { type: 'img', src: '/coffee.webp' },
      { type: 'img', src: '/coffee.gif' },
    ];

    (async () => {
      for (const c of candidates) {
        try {
          const res = await fetch(c.src, { method: 'HEAD' });
          if (res.ok) {
            if (!cancelled) setIntroMedia(c);
            return;
          }
        } catch {}
      }
      if (!cancelled) setIntroGifError(true);
    })();

    return () => { cancelled = true; };
  }, []);

  const t = {
    en: [
      { icon: '☕', title: 'You’re at a coffee shop…', text: 'You pay with a blockchain card. People around can see your wallet address, balance, and history.', highlight: 'Would you use a card that exposes your entire financial life?' },
      { icon: '🙅', title: 'Of course you wouldn’t.', text: 'Everyday payments demand confidentiality.', highlight: 'Privacy isn’t a luxury — it’s a requirement.' },
      { icon: '🔐', title: 'ZK ≠ private amounts', text: 'ZK often hides identity. Your amounts, balances, and timing can still be analyzed.', highlight: 'Merchants and observers can profile your behavior.' },
      { icon: '🧠', title: 'FHE: compute on encrypted data', text: 'Amounts and balances stay encrypted while operations happen on-chain.', highlight: 'Bank‑grade confidentiality, on a public ledger.' },
      { icon: '🏥', title: 'Real use cases', text: 'Payroll, donations, healthcare, AI, public services — need private computation.', highlight: 'Share outcomes, not raw data.' },
      { icon: '✨', title: 'Cofhe Shop on Solana', text: 'Brew, shield, transfer — your amounts remain confidential with Inco.', highlight: 'Pay privately. Enjoy your coffee.' },
    ],
    tr: [
      { icon: '☕', title: 'Bir kahve dükkânındasın…', text: 'Blokzincir kartıyla ödüyorsun. Etraftakiler cüzdan adresini, bakiyeni ve geçmişini görebiliyor.', highlight: 'Tüm finansal hayatını ifşa eden bir kartı kullanır mıydın?' },
      { icon: '🙅', title: 'Tabii ki kullanmazdın.', text: 'Günlük ödemelerde gizlilik şarttır.', highlight: 'Mahremiyet lüks değil — gerekliliktir.' },
      { icon: '🔐', title: 'ZK ≠ gizli tutar', text: 'ZK çoğunlukla kimliği gizler. Tutarlar, bakiyeler, zamanlama hâlâ analiz edilebilir.', highlight: 'İşletmeler ve gözlemciler davranışını profilleyebilir.' },
      { icon: '🧠', title: 'FHE: şifreli veride işlem', text: 'Tutar ve bakiye şifreli kalır; işlemler zincir üzerinde yapılır.', highlight: 'Açık defterde bankacılık seviyesinde gizlilik.' },
      { icon: '🏥', title: 'Gerçek kullanım alanları', text: 'Maaş, bağış, sağlık verisi, yapay zeka, kamu hizmetleri — özel hesaplama ister.', highlight: 'Sonuçları paylaş, ham veriyi değil.' },
      { icon: '✨', title: 'Cofhe Shop (Solana)', text: 'Demle, shield et, transfer et — tutarların Inco ile gizli kalır.', highlight: 'Gizli öde. Kahveni keyifle iç.' },
    ],
    zh: [
      { icon: '☕', title: '你在咖啡店…', text: '用区块链卡支付。周围的人能看到你的地址、余额和历史。', highlight: '你会使用一张暴露全部财务信息的卡吗？' },
      { icon: '🙅', title: '当然不会。', text: '日常支付需要保密。', highlight: '隐私不是奢侈品，而是必需品。' },
      { icon: '🔐', title: 'ZK ≠ 金额保密', text: 'ZK 多隐藏身份；金额、余额、时间仍可被分析。', highlight: '商家和观察者可以对你的行为建模。' },
      { icon: '🧠', title: 'FHE：在加密数据上计算', text: '金额和余额保持加密，链上完成运算。', highlight: '在公开账本上实现银行级保密。' },
      { icon: '🏥', title: '真实场景', text: '工资、捐赠、医疗、AI、公共服务 —— 需要私密计算。', highlight: '共享结果，不暴露原始数据。' },
      { icon: '✨', title: 'Cofhe Shop（Solana）', text: '冲泡、盾化、转账 —— 金额在 Inco 下保持保密。', highlight: '私密支付，享受咖啡。' },
    ],
  } as const;

  const slides = t[lang];

  const nextSlide = () => {
    if (currentSlide < slides.length - 1) {
      setCurrentSlide(currentSlide + 1);
    }
  };

  const prevSlide = () => {
    if (currentSlide > 0) {
      setCurrentSlide(currentSlide - 1);
    }
  };

  const isLastSlide = currentSlide === slides.length - 1;

  return (
    <div className="fixed inset-0 bg-[#1a1a1a] z-[100] flex flex-col items-center justify-center p-6">
      <style jsx global>{`
        @import url('https://fonts.googleapis.com/css2?family=Press+Start+2P&family=VT323&display=swap');
      `}</style>
      
      {/* Progress dots */}
      {/* Progress dots */}
      <div className="absolute top-8 left-8 flex gap-2">
        {slides.map((_, idx) => (
          <div
            key={idx}
            className={`w-3 h-3 border-2 border-white transition-all ${
              idx === currentSlide ? "bg-white" : "bg-transparent"
            } ${idx < currentSlide ? "bg-gray-500" : ""}`}
          />
        ))}
      </div>

      {/* Language selector */}
      <div className="absolute top-6 right-6">
        <select
          value={lang}
          onChange={(e) => onChangeLang(e.target.value as 'en'|'tr'|'zh')}
          className="px-3 py-2 bg-white text-black border-2 border-black font-['Press_Start_2P'] text-[10px] shadow-[4px_4px_0px_0px_#000]"
        >
          <option value="en">English</option>
          <option value="tr">Türkçe</option>
          <option value="zh">中文</option>
        </select>
      </div>

      {/* Card */}
      <div className="w-full max-w-lg bg-[#2c2c2c] border-4 border-black shadow-[8px_8px_0px_0px_#000] p-8 text-center">
        <div className="mb-6 flex justify-center">
          {currentSlide === 0 ? (
            introMedia ? (
              introMedia.type === 'video' ? (
                <video
                  src={introMedia.src}
                  autoPlay
                  loop
                  muted
                  playsInline
                  className="w-48 h-48"
                  style={{ filter: 'contrast(110%) saturate(110%)' as any }}
                  onError={() => setIntroGifError(true)}
                />
              ) : (
                <img
                  src={introMedia.src}
                  alt=""
                  className="w-48 h-48 object-contain"
                  style={{ imageRendering: 'pixelated' as any }}
                  onError={() => setIntroGifError(true)}
                />
              )
            ) : introGifError ? (
              <div className="text-6xl">{slides[0].icon}</div>
            ) : (
              <img
                src="/coffee.gif"
                alt=""
                className="w-48 h-48 object-contain"
                style={{ imageRendering: 'pixelated' as any }}
                onError={() => setIntroGifError(true)}
              />
            )
          ) : (
            <div className="text-6xl">{slides[currentSlide].icon}</div>
          )}
        </div>
        <h2 className="font-['Press_Start_2P'] text-white text-sm leading-relaxed mb-4">
          {slides[currentSlide].title}
        </h2>
        <p className="font-['VT323'] text-gray-300 text-2xl mb-4">
          {slides[currentSlide].text}
        </p>
        <div className="bg-black/50 border-2 border-dashed border-gray-500 p-3">
          <p className="font-['VT323'] text-yellow-400 text-xl">
            {slides[currentSlide].highlight}
          </p>
        </div>
      </div>

      {/* Navigation */}
      <div className="mt-8 flex gap-4">
        {currentSlide > 0 && (
          <button
            onClick={prevSlide}
            className="px-6 py-3 bg-gray-700 text-white border-2 border-black font-['Press_Start_2P'] text-[10px] hover:bg-gray-600 active:translate-y-1 shadow-[4px_4px_0px_0px_#000] active:shadow-none"
          >
            ← BACK
          </button>
        )}
        
        {isLastSlide ? (
          <button
            onClick={onEnter}
            className="px-8 py-3 bg-white text-black border-2 border-black font-['Press_Start_2P'] text-[10px] hover:bg-gray-200 active:translate-y-1 shadow-[4px_4px_0px_0px_#000] active:shadow-none animate-pulse"
          >
            ☕ {lang === 'en' ? 'ENTER SHOP' : lang === 'tr' ? 'DÜKKANA GİR' : '进入商店'}
          </button>
        ) : (
          <button
            onClick={nextSlide}
            className="px-6 py-3 bg-white text-black border-2 border-black font-['Press_Start_2P'] text-[10px] hover:bg-gray-200 active:translate-y-1 shadow-[4px_4px_0px_0px_#000] active:shadow-none"
          >
            {lang === 'en' ? 'NEXT →' : lang === 'tr' ? 'İLERİ →' : '下一步 →'}
          </button>
        )}
      </div>

      {/* Skip button */}
      {!isLastSlide && (
        <button
          onClick={onEnter}
          className="mt-6 text-gray-500 font-['VT323'] text-lg hover:text-white transition-colors"
        >
          {lang === 'en' ? 'Skip intro →' : lang === 'tr' ? 'Introyu geç →' : '跳过介绍 →'}
        </button>
      )}
    </div>
  );
};

export default function Home() {
  const wallet = useAnchorWallet();
  const { publicKey, sendTransaction, signMessage: signMsg } = useWallet();

  const [showIntro, setShowIntro] = useState(true);
  const [lang, setLang] = useState<'en'|'tr'|'zh'>('en');
  const [publicBalance, setPublicBalance] = useState<number>(0);
  const [encryptedDisplay, setEncryptedDisplay] = useState<string>("******");
  const [realBalance, setRealBalance] = useState<string>("0");
  const [decryptedBalance, setDecryptedBalance] = useState<string | null>(null);
  const [confidentialAmount, setConfidentialAmount] = useState<string | null>(null);
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [loading, setLoading] = useState(false);
  const [showDecrypted, setShowDecrypted] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [shieldAmount, setShieldAmount] = useState("");
  const [transferAmount, setTransferAmount] = useState("");
  const [recipientInput, setRecipientInput] = useState("");

  const [alertState, setAlertState] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    type: "success" | "error";
    tx?: string;
  }>({
    isOpen: false,
    title: "",
    message: "",
    type: "success"
  });

  const showAlert = (title: string, message: string, type: "success" | "error", tx?: string) => {
    setAlertState({ isOpen: true, title, message, type, tx });
  };
  const closeAlert = () => setAlertState((prev) => ({ ...prev, isOpen: false }));

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const getRobustConnection = useCallback(() => {
    const apiKey = process.env.NEXT_PUBLIC_HELIUS_API_KEY;
    const url = apiKey
      ? "https://devnet.helius-rpc.com/?api-key=" + apiKey
      : "https://api.devnet.solana.com";
    return new Connection(url, {
      commitment: "confirmed",
      confirmTransactionInitialTimeout: 60000
    });
  }, []);

  const getProgram = useCallback(() => {
    const connection = getRobustConnection();
    if (!wallet) {
      console.warn("Wallet not connected");
      return null;
    }
    const provider = new AnchorProvider(connection, wallet, {
      preflightCommitment: "confirmed"
    });
    return new Program(IDL, PROGRAM_ID, provider);
  }, [wallet, getRobustConnection]);

  const getPda = useCallback((owner: PublicKey) => {
    return PublicKey.findProgramAddressSync(
      [Buffer.from("coffee_account"), owner.toBuffer()],
      PROGRAM_ID
    )[0];
  }, []);

  const fetchData = useCallback(async () => {
    if (!wallet?.publicKey) return;
    const connection = getRobustConnection();

    try {
      const ata = await getAssociatedTokenAddress(COFFEE_TOKEN_MINT, wallet.publicKey);
      const bal = await connection.getTokenAccountBalance(ata, "confirmed");
      setPublicBalance(bal.value.uiAmount || 0);
    } catch (e) {
      setPublicBalance(0);
    }

    const program = getProgram();
    if (!program) return;
    try {
      const pda = getPda(wallet.publicKey);
      const account = (await program.account.coffeeAccount.fetch(pda, "confirmed")) as any;
      if (account.amount && account.amount > 0) {
        setEncryptedDisplay("SHIELDED");
        setRealBalance("Locked");
        setDecryptedBalance(null);
      } else {
        setEncryptedDisplay("NO SHIELD");
        setRealBalance("Ready to Shield");
        setDecryptedBalance(null);
      }
    } catch (e) {
      setRealBalance("--");
      setEncryptedDisplay("Not Created");
      setDecryptedBalance(null);
    }
  }, [wallet?.publicKey, getProgram, getPda, getRobustConnection]);

  const signMessageWithPhantom = async (message: Uint8Array): Promise<Uint8Array> => {
    if (!wallet) throw new Error("Wallet not connected");
    try {
      const phantomWindow = window as any;
      if (phantomWindow?.solana?.isPhantom) {
        try {
          const messageBuffer = Buffer.from(message);
          const result = await phantomWindow.solana.signMessage(messageBuffer);
          return new Uint8Array(result.signature);
        } catch (e) {
          console.warn("Phantom native sign failed, fallback...", e);
        }
      }
      if (signMsg) {
        const sig = await signMsg(message);
        return sig;
      }
      throw new Error("No sign method available");
    } catch (e: any) {
      throw new Error("Sign error: " + e.message);
    }
  };

  const decryptBalance = async () => {
    if (!wallet?.publicKey) {
      alert("Wallet must be connected");
      return;
    }

    setIsDecrypting(true);
    try {
      const program = getProgram();
      if (!program) throw new Error("Program not loaded");

      const pda = getPda(wallet.publicKey);
      const connection = getRobustConnection();
      const accInfo = await connection.getAccountInfo(pda, "confirmed");
      if (!accInfo || !accInfo.data) {
        alert("No shielded balance to display");
        return;
      }

      try {
        const dataBuf = Buffer.from(accInfo.data);
        if (dataBuf.length < 57) {
          throw new Error("Account data too small: " + dataBuf.length + " bytes, expected 57");
        }

        const amountBytes = dataBuf.slice(40, 56);
        let handleBigInt = BigInt(0);
        for (let i = 0; i < 16; i++) {
          handleBigInt += BigInt(amountBytes[i]) << BigInt(i * 8);
        }
        const handle = handleBigInt.toString();

        if (handleBigInt === BigInt(0)) {
          alert("Balance is 0 or not yet shielded");
          return;
        }

        await loadIncoSDK();
        if (!attestedDecrypt) {
          alert("Attested Decrypt SDK failed to load");
          return;
        }

        const [allowancePda] = getAllowancePda(handleBigInt, wallet.publicKey);
        const allowanceInfo = await connection.getAccountInfo(allowancePda);
        if (!allowanceInfo) {
          console.log("Allowance account missing, calling grant_decrypt_access...");
          const program = getProgram();
          if (!program) throw new Error("Program not loaded");

          const grantIx = await program.methods
            .grantDecryptAccess()
            .accounts({
              coffeeAccount: pda,
              authority: wallet.publicKey,
              incoLightningProgram: INCO_LIGHTNING_ID,
              systemProgram: web3.SystemProgram.programId
            })
            .remainingAccounts([
              { pubkey: allowancePda, isSigner: false, isWritable: true },
              { pubkey: wallet.publicKey, isSigner: false, isWritable: false }
            ])
            .instruction();

          const grantTx = new web3.Transaction().add(grantIx);
          const { blockhash } = await DEVNET_CONNECTION.getLatestBlockhash();
          grantTx.recentBlockhash = blockhash;
          grantTx.feePayer = wallet.publicKey;

          if (!wallet.signTransaction) throw new Error("Wallet does not support signTransaction");
          const signedGrantTx = await wallet.signTransaction(grantTx);
          const grantSig = await DEVNET_CONNECTION.sendRawTransaction(signedGrantTx.serialize(), {
            skipPreflight: true,
            maxRetries: 3
          });
          await DEVNET_CONNECTION.confirmTransaction(grantSig, "confirmed");
        }

        const decryptPromise = attestedDecrypt([handle], {
          address: wallet.publicKey,
          signMessage: signMessageWithPhantom
        });

        const timeoutPromise = new Promise((_, reject) =>
          setTimeout(() => reject(new Error("Decrypt timeout")), 60000)
        );

        const result = (await Promise.race([decryptPromise, timeoutPromise])) as any;

        if (result.plaintexts && result.plaintexts.length > 0) {
          const balanceStr = result.plaintexts[0];
          const balanceBigInt = BigInt(balanceStr);
          const decimals = BigInt(10) ** BigInt(9);
          const actualBalance = balanceBigInt / decimals;
          setConfidentialAmount(actualBalance + " COFFEE");
          setDecryptedBalance(null); // optional: clear any previous popup text
          // Do not auto-toggle eye; user controls visibility via the eye button (frontend-only)
        } else {
          setConfidentialAmount(null);
          alert("Decrypt failed - empty result");
        }
      } catch (parseErr: any) {
        alert("Decrypt error: " + parseErr.message);
        return;
      }
    } catch (error: any) {
      const msg = error?.message || "Unknown error";
      alert("Decrypt failed: " + msg);
      setDecryptedBalance(null);
    } finally {
      setIsDecrypting(false);
    }
  };

  useEffect(() => {
    if (wallet?.publicKey) {
      fetchData();
      const interval = setInterval(fetchData, 5000);
      return () => clearInterval(interval);
    }
  }, [wallet?.publicKey, fetchData]);

  const handleMint = async () => {
    if (!wallet?.publicKey) {
      return showAlert("Error", "Wallet not connected!", "error");
    }

    setLoading(true);
    try {
      const program = getProgram();
      if (!program) throw new Error("Program not loaded");

      const walletPubkey = wallet.publicKey;
      const [authorityPda] = PublicKey.findProgramAddressSync(
        [Buffer.from("authority")],
        PROGRAM_ID
      );
      const userAta = await getAssociatedTokenAddress(COFFEE_TOKEN_MINT, walletPubkey);

      // Check if ATA exists, create if not
      const connection = getRobustConnection();
      const ataInfo = await connection.getAccountInfo(userAta);
      
      if (!ataInfo) {
        console.log("Creating ATA for user...");
        const createAtaIx = createAssociatedTokenAccountInstruction(
          walletPubkey, // payer
          userAta,      // ata
          walletPubkey, // owner
          COFFEE_TOKEN_MINT // mint
        );
        const tx = new Transaction().add(createAtaIx);
        tx.feePayer = walletPubkey;
        const { blockhash } = await connection.getLatestBlockhash();
        tx.recentBlockhash = blockhash;
        
        const signedTx = await wallet.signTransaction(tx);
        const sig = await connection.sendRawTransaction(signedTx.serialize());
        await connection.confirmTransaction(sig, "confirmed");
        console.log("ATA created:", sig);
      }

      let tx: string;
      try {
        tx = await program.methods
          .brewCoffee()
          .accounts({
            mint: COFFEE_TOKEN_MINT,
            userTokenAccount: userAta,
            programAuthority: authorityPda,
            signer: walletPubkey
          })
          .rpc({ skipPreflight: false });

        showAlert("Success", "100 Fresh Coffee Added!", "success", tx);
      } catch (txError: any) {
        if (txError.signature) {
          showAlert(
            "Error",
            "Transaction failed! Check explorer: " + txError.signature,
            "error",
            txError.signature
          );
        } else {
          throw txError;
        }
        return;
      }

      await fetchData();

      try {
        const connection = getRobustConnection();
        const pda = getPda(walletPubkey);
        const accInfo = await connection.getAccountInfo(pda, "confirmed");
        if (!accInfo) {
          const initIx = await program.methods
            .initializeAccount()
            .accounts({
              coffeeAccount: pda,
              owner: walletPubkey,
              payer: walletPubkey,
              incoLightningProgram: INCO_LIGHTNING_ID,
              systemProgram: web3.SystemProgram.programId
            })
            .instruction();

          const initTx = new web3.Transaction().add(initIx);
          const { blockhash } = await connection.getLatestBlockhash();
          initTx.recentBlockhash = blockhash;
          initTx.feePayer = walletPubkey;

          const sig = await sendTxWithTimeout(
            () => sendTransaction(initTx, connection, { skipPreflight: true }),
            30000,
            "CoffeeAccount Init"
          );
          showAlert("Success", "CoffeeAccount created successfully", "success", sig);
          setTimeout(fetchData, 1500);
        }
      } catch (e) {
        console.warn("CoffeeAccount check error:", e);
      }
    } catch (err: any) {
      showAlert("Error", "Mint Failed: " + (err.message || "Unknown Error"), "error");
    } finally {
      setLoading(false);
    }
  };

  const handleShield = async () => {
    if (!wallet?.publicKey || !shieldAmount) return;
    const amount = parseInt(shieldAmount);
    if (isNaN(amount) || amount <= 0) return showAlert("Error", "Invalid Amount", "error");
    if (amount > publicBalance) return showAlert("Error", "Insufficient Balance", "error");

    setLoading(true);
    try {
      const connection = getRobustConnection();
      const program = getProgram();
      if (!program) throw new Error("Program not loaded");

      const walletPubkey = wallet.publicKey;
      const pda = getPda(walletPubkey);
      const userAta = await getAssociatedTokenAddress(COFFEE_TOKEN_MINT, walletPubkey);

      const accInfo = await connection.getAccountInfo(pda);
      if (!accInfo) {
        const initIx = await program.methods
          .initializeAccount()
          .accounts({
            coffeeAccount: pda,
            owner: walletPubkey,
            payer: walletPubkey,
            incoLightningProgram: INCO_LIGHTNING_ID,
            systemProgram: web3.SystemProgram.programId
          })
          .instruction();

        const initTx = new web3.Transaction().add(initIx);
        const { blockhash, lastValidBlockHeight } = await DEVNET_CONNECTION.getLatestBlockhash();
        initTx.recentBlockhash = blockhash;
        initTx.feePayer = walletPubkey;

        if (!wallet.signTransaction) throw new Error("Wallet does not support signTransaction");
        const signedInitTx = await wallet.signTransaction(initTx);
        const initSig = await DEVNET_CONNECTION.sendRawTransaction(signedInitTx.serialize(), {
          skipPreflight: true,
          maxRetries: 3
        });

        await DEVNET_CONNECTION.confirmTransaction(
          { signature: initSig, blockhash, lastValidBlockHeight },
          "confirmed"
        );
      }

      let ciphertext: Buffer;
      const ciphertextHex = await encrypt64(BigInt(amount * 10 ** 9));
      ciphertext = Buffer.from(ciphertextHex.replace("0x", ""), "hex");

      const shieldIxForSim = await program.methods
        .shield(ciphertext, 0, new BN(amount * 10 ** 9))
        .accounts({
          coffeeAccount: pda,
          mint: COFFEE_TOKEN_MINT,
          userTokenAccount: userAta,
          authority: walletPubkey,
          incoLightningProgram: INCO_LIGHTNING_ID,
          tokenProgram: TOKEN_PROGRAM_ID,
          systemProgram: web3.SystemProgram.programId
        })
        .instruction();

      const txForSim = new web3.Transaction().add(shieldIxForSim);
      const { blockhash: simBlockhash } = await DEVNET_CONNECTION.getLatestBlockhash();
      txForSim.recentBlockhash = simBlockhash;
      txForSim.feePayer = walletPubkey;

      let newHandle: bigint;
      const simulation = await DEVNET_CONNECTION.simulateTransaction(txForSim, undefined, [pda]);
      if (simulation.value.err) {
        showAlert("Simulation Error", "TX simulation failed: " + JSON.stringify(simulation.value.err), "error");
        return;
      }

      if (simulation.value.accounts && simulation.value.accounts[0]?.data) {
        const accountData = Buffer.from(simulation.value.accounts[0].data[0], "base64");
        newHandle = extractHandleFromAccountData(accountData);
      } else {
        throw new Error("Could not get account data from simulation");
      }

      const [allowancePda] = getAllowancePda(newHandle, walletPubkey);

      const shieldIx = await program.methods
        .shield(ciphertext, 0, new BN(amount * 10 ** 9))
        .accounts({
          coffeeAccount: pda,
          mint: COFFEE_TOKEN_MINT,
          userTokenAccount: userAta,
          authority: walletPubkey,
          incoLightningProgram: INCO_LIGHTNING_ID,
          tokenProgram: TOKEN_PROGRAM_ID,
          systemProgram: web3.SystemProgram.programId
        })
        .remainingAccounts([
          { pubkey: allowancePda, isSigner: false, isWritable: true },
          { pubkey: walletPubkey, isSigner: false, isWritable: false }
        ])
        .instruction();

      const tx = new web3.Transaction().add(shieldIx);
      const { blockhash: shieldBlockhash, lastValidBlockHeight: shieldLastValid } =
        await DEVNET_CONNECTION.getLatestBlockhash();
      tx.recentBlockhash = shieldBlockhash;
      tx.feePayer = walletPubkey;

      if (!wallet.signTransaction) throw new Error("Wallet does not support signTransaction");
      const signedTx = await wallet.signTransaction(tx);
      const shieldSig = await DEVNET_CONNECTION.sendRawTransaction(signedTx.serialize(), {
        skipPreflight: true,
        maxRetries: 3
      });

      showAlert("Success", amount + " COFFEE successfully shielded!", "success", shieldSig);
      setShieldAmount("");
      setTimeout(fetchData, 2000);
    } catch (err: any) {
      const errorMsg = err?.logs?.join("\n") || err?.message || JSON.stringify(err) || "Unknown Error";
      showAlert("Error", "Shield Error: " + errorMsg, "error");
    } finally {
      setLoading(false);
    }
  };

  const handleTransfer = async () => {
    if (!wallet?.publicKey || !recipientInput || !transferAmount) {
      return showAlert("Error", "Please fill all fields!", "error");
    }

    const amount = parseInt(transferAmount);
    if (isNaN(amount) || amount <= 0) return showAlert("Error", "Invalid Amount!", "error");

    setLoading(true);
    try {
      const program = getProgram();
      if (!program) throw new Error("Program not loaded");

      const connection = getRobustConnection();
      const walletPubkey = wallet.publicKey;
      const sourcePda = getPda(walletPubkey);
      const destPubkey = new PublicKey(recipientInput);
      const destPda = getPda(destPubkey);

      const encryptedHex = await encrypt64(BigInt(amount * 10 ** 9));
      const ciphertext = Buffer.from(encryptedHex.replace("0x", ""), "hex");

      const destAccInfo = await connection.getAccountInfo(destPda);
      if (!destAccInfo) {
        const initSig = await program.methods
          .initializeAccount()
          .accounts({
            coffeeAccount: destPda,
            owner: destPubkey,
            payer: walletPubkey,
            incoLightningProgram: INCO_LIGHTNING_ID,
            systemProgram: web3.SystemProgram.programId
          })
          .rpc({ skipPreflight: true });
        await connection.confirmTransaction(initSig, "confirmed");
      }

      const transferSig = await program.methods
        .transfer(ciphertext, 0)
        .accounts({
          source: sourcePda,
          destination: destPda,
          authority: walletPubkey,
          incoLightningProgram: INCO_LIGHTNING_ID,
          systemProgram: web3.SystemProgram.programId
        })
        .rpc({ skipPreflight: true });

      await connection.confirmTransaction(transferSig, "confirmed");

      showAlert("Success", amount + " COFFEE transferred confidentially!", "success", transferSig);
      setIsTransferModalOpen(false);
      setTransferAmount("");
      setRecipientInput("");
      setTimeout(fetchData, 2000);
    } catch (error: any) {
      showAlert("Error", "Transfer Error: " + (error.message || "Unknown Error"), "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
    {showIntro && (
      <IntroScreen
        onEnter={() => setShowIntro(false)}
        lang={lang}
        onChangeLang={setLang}
      />
    )}
  <main className="min-h-screen pb-16 bg-[#1a1a1a] text-[#d4d4d4] font-['VT323'] selection:bg-gray-700 selection:text-white">
      <style jsx global>{"@import url('https://fonts.googleapis.com/css2?family=Press+Start+2P&family=VT323&display=swap');"}</style>

      <nav className="border-b-4 border-black bg-[#d4d4d4] sticky top-0 z-20 shadow-xl">
        <div className="max-w-6xl mx-auto px-6 h-20 flex justify-between items-center">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-black flex items-center justify-center text-white border-4 border-gray-600 shadow-[4px_4px_0px_0px_rgba(0,0,0,0.5)]">
              <Icons.Coffee />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-black font-['Press_Start_2P'] leading-tight">
              COFHE<br />SHOP
            </h1>
          </div>
          <div className="flex gap-4">
            {isMounted && (
              <WalletMultiButton
                style={{
                  backgroundColor: "#1a1a1a",
                  color: "white",
                  fontFamily: "'Press Start 2P', cursive",
                  fontSize: "10px",
                  border: "2px solid black",
                  borderRadius: "0",
                  boxShadow: "4px 4px 0px 0px #000"
                }}
              />
            )}
          </div>
        </div>
      </nav>

      <div className="max-w-6xl mx-auto px-6 py-10">
        <div className="flex flex-col md:flex-row justify-between items-end mb-12 border-b-4 border-dashed border-gray-700 pb-8">
          <div>
            <div className="bg-black text-white inline-block px-2 py-1 mb-2 font-['Press_Start_2P'] text-[10px] border-2 border-white">
              WELCOME
            </div>
            <h2 className="text-4xl text-white drop-shadow-[2px_2px_0px_#000]">
              Manage Your <br /> Coffee Assets
            </h2>
          </div>
          <button
            onClick={handleMint}
            disabled={loading}
            className="group relative bg-white text-black px-6 py-4 border-4 border-black shadow-[6px_6px_0px_0px_#000] active:translate-y-1 active:shadow-[2px_2px_0px_0px_#000] transition-all hover:bg-gray-200"
          >
            <div className="flex items-center gap-3 font-['Press_Start_2P'] text-xs">
              {loading ? <span className="animate-spin"></span> : <Icons.Coffee />} BREW COFFEE (+100)
            </div>
          </button>
        </div>

        <div className="mb-16 bg-[#2c2c2c] border-4 border-black p-8 relative shadow-[8px_8px_0px_0px_#000]">
          <div className="absolute -top-4 left-6 bg-black text-white px-3 py-1 font-['Press_Start_2P'] text-[10px] border-2 border-white">
            ENCRYPTED VAULT
          </div>
          <div className="flex items-center justify-between">
            <div className="flex-1">
              <p className="text-gray-500 text-xl mb-2 font-mono uppercase tracking-widest">
                // Confidential Balance
              </p>
              <div className="flex items-center gap-4">
                <span className="text-7xl font-bold text-white tracking-tighter font-mono">
                  {showDecrypted ? (confidentialAmount ?? "Locked") : "****"}
                </span>
                <span className="text-2xl text-gray-400">LATTE</span>
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <button
                onClick={() => setShowDecrypted(!showDecrypted)}
                className="w-16 h-16 border-4 border-black bg-[#1a1a1a] hover:bg-[#3d3d3d] flex items-center justify-center text-white active:scale-95 transition-transform"
              >
                {showDecrypted ? <Icons.EyeClosed /> : <Icons.EyeOpen />}
              </button>
              <button
                onClick={decryptBalance}
                disabled={isDecrypting}
                className="px-3 py-2 border-2 border-white bg-black text-white font-['Press_Start_2P'] text-[8px] hover:bg-gray-800 active:translate-y-1 transition-all disabled:opacity-50 whitespace-nowrap"
              >
                {isDecrypting ? "..." : "DECRYPT"}
              </button>
            </div>
          </div>
          <div className="mt-6 flex items-center gap-2 text-gray-400 text-lg">
            <Icons.Lock />
            <span>Secured by FHE (Inco Network)</span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
          <div className="bg-[#d4d4d4] border-4 border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,0.5)] flex flex-col h-full">
            <MacHeader title="PUBLIC_WALLET.exe" />
            <div className="p-6 flex-1 flex flex-col bg-white text-black">
              <div className="flex justify-between items-start mb-6 border-b-2 border-black pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-black border-2 border-black flex items-center justify-center text-white font-bold text-xl shadow-[2px_2px_0px_0px_#000]">
                    $
                  </div>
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

          <div className="bg-[#d4d4d4] border-4 border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,0.5)] flex flex-col h-full">
            <MacHeader title="FHE_ASSETS.dmg" />
            <div className="p-6 flex-1 flex flex-col bg-[#2c2c2c] text-white relative overflow-hidden">
              <div className="absolute inset-0 bg-[linear-gradient(rgba(18,16,16,0)_50%,rgba(0,0,0,0.25)_50%)] z-0 bg-[length:100%_2px] pointer-events-none opacity-50"></div>
              <div className="relative z-10 flex justify-between items-start mb-6 border-b-2 border-gray-600 pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-white border-2 border-black flex items-center justify-center text-black font-bold text-xl shadow-[2px_2px_0px_0px_#000]">
                    C
                  </div>
                  <div>
                    <p className="font-bold text-lg leading-none">cTOKEN</p>
                    <p className="text-sm opacity-70 font-mono">Confidential</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-2xl font-bold font-mono">
                    {showDecrypted ? (confidentialAmount ?? "--") : "******"}
                  </p>
                </div>
              </div>
              <div className="mb-4 p-3 bg-black/50 border border-gray-600 rounded font-mono text-xs break-all">
                <p className="text-green-400 mb-1">Status:</p>
                <p className="text-white">{encryptedDisplay}</p>
              </div>
              <div className="mt-auto relative z-10">
                <button
                  onClick={() => setIsTransferModalOpen(true)}
                  className="w-full bg-white text-black border-2 border-black font-['Press_Start_2P'] text-[10px] py-4 hover:bg-gray-200 active:translate-y-1 shadow-[4px_4px_0px_0px_#000] active:shadow-none transition-all flex justify-center items-center gap-2"
                >
                  <Icons.Send /> INITIATE TRANSFER
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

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
                  <label className="block text-sm font-bold mb-1 uppercase tracking-wide font-['Press_Start_2P']">
                    Recipient
                  </label>
                  <input
                    type="text"
                    placeholder="Wallet Public Key..."
                    value={recipientInput}
                    onChange={(e) => setRecipientInput(e.target.value)}
                    className="w-full bg-[#ececec] border-2 border-black p-3 focus:outline-none focus:bg-white font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold mb-1 uppercase tracking-wide font-['Press_Start_2P']">
                    Amount
                  </label>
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
      <RetroModal
        isOpen={alertState.isOpen}
        onClose={closeAlert}
        title={alertState.title}
        message={alertState.message}
        type={alertState.type}
        tx={alertState.tx}
      />
    </main>
    {/* Footer ribbon / marquee (powered by logos) */}
    <footer className="w-full fixed bottom-0 left-0 right-0 bg-black/90 text-white z-50">
      <div className="max-w-6xl mx-auto px-4">
        <div className="overflow-hidden">
          <div className="marquee flex items-center py-3">
            <div className="marquee-track flex gap-8 items-center">
              {/* Group A */}
              <div className="marquee-group flex gap-8 items-center">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] uppercase tracking-wider font-['Press_Start_2P'] mr-2">Powered by</span>
                  <img src="/inco.jpg" alt="Inco" className="h-6" />
                  <span className="text-[10px] uppercase tracking-wider font-['Press_Start_2P']">Inco</span>
                </div>
                <div className="flex items-center gap-2">
                  <img src="/arfdao.png" alt="ARFDAO" className="h-6" />
                  <span className="text-[10px] uppercase tracking-wider font-['Press_Start_2P']">ΣARFDAO</span>
                </div>
                <div className="flex items-center gap-2">
                  <img src="/solana.jpg" alt="Solana" className="h-6" />
                  <span className="text-[10px] uppercase tracking-wider font-['Press_Start_2P']">Solana</span>
                </div>
                <div className="flex items-center gap-2">
                  <img src="/helius.png" alt="Helius" className="h-6" />
                  <span className="text-[10px] uppercase tracking-wider font-['Press_Start_2P']">Helius</span>
                </div>
              </div>

              {/* Group B */}
              <div className="marquee-group flex gap-8 items-center">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] uppercase tracking-wider font-['Press_Start_2P'] mr-2">Powered by</span>
                  <img src="/inco.jpg" alt="Inco" className="h-6" />
                  <span className="text-[10px] uppercase tracking-wider font-['Press_Start_2P']">Inco</span>
                </div>
                <div className="flex items-center gap-2">
                  <img src="/arfdao.png" alt="ARFDAO" className="h-6" />
                  <span className="text-[10px] uppercase tracking-wider font-['Press_Start_2P']">ΣARFDAO</span>
                </div>
                <div className="flex items-center gap-2">
                  <img src="/solana.jpg" alt="Solana" className="h-6" />
                  <span className="text-[10px] uppercase tracking-wider font-['Press_Start_2P']">Solana</span>
                </div>
                <div className="flex items-center gap-2">
                  <img src="/helius.png" alt="Helius" className="h-6" />
                  <span className="text-[10px] uppercase tracking-wider font-['Press_Start_2P']">Helius</span>
                </div>
              </div>

              {/* Group C */}
              <div className="marquee-group flex gap-8 items-center">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] uppercase tracking-wider font-['Press_Start_2P'] mr-2">Powered by</span>
                  <img src="/inco.jpg" alt="Inco" className="h-6" />
                  <span className="text-[10px] uppercase tracking-wider font-['Press_Start_2P']">Inco</span>
                </div>
                <div className="flex items-center gap-2">
                  <img src="/arfdao.png" alt="ARFDAO" className="h-6" />
                  <span className="text-[10px] uppercase tracking-wider font-['Press_Start_2P']">ΣARFDAO</span>
                </div>
                <div className="flex items-center gap-2">
                  <img src="/solana.jpg" alt="Solana" className="h-6" />
                  <span className="text-[10px] uppercase tracking-wider font-['Press_Start_2P']">Solana</span>
                </div>
                <div className="flex items-center gap-2">
                  <img src="/helius.png" alt="Helius" className="h-6" />
                  <span className="text-[10px] uppercase tracking-wider font-['Press_Start_2P']">Helius</span>
                </div>
              </div>

            </div>
          </div>
        </div>
      </div>
    </footer>
    </>
  );
}
