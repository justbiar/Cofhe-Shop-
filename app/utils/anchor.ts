import { Program, AnchorProvider, setProvider } from "@coral-xyz/anchor";
import { Connection, PublicKey } from "@solana/web3.js";

console.log("🔥🔥 IDL GÜNCELLENDİ (TRANSFER EKLENDİ) 🔥🔥");

const IDL_JSON = {
    "version": "0.1.0",
    "name": "cofhe",
    "instructions": [
        {
            "name": "open_shop",
            "accounts": [
                { "name": "coffee_account", "isMut": true, "isSigner": false },
                { "name": "signer", "isMut": true, "isSigner": true },
                { "name": "system_program", "isMut": false, "isSigner": false }
            ],
            "args": []
        },
        {
            "name": "brew_coffee",
            "accounts": [
                { "name": "token_mint", "isMut": true, "isSigner": false },
                { "name": "user_token_account", "isMut": true, "isSigner": false },
                { "name": "auth", "isMut": false, "isSigner": false },
                { "name": "signer", "isMut": true, "isSigner": true },
                { "name": "token_program", "isMut": false, "isSigner": false },
                { "name": "associated_token_program", "isMut": false, "isSigner": false },
                { "name": "system_program", "isMut": false, "isSigner": false }
            ],
            "args": [{ "name": "amount", "type": "u64" }]
        },
        {
            "name": "deposit_token",
            "accounts": [
                { "name": "coffee_account", "isMut": true, "isSigner": false },
                { "name": "token_mint", "isMut": false, "isSigner": false },
                { "name": "user_token_account", "isMut": true, "isSigner": false },
                { "name": "vault_token_account", "isMut": true, "isSigner": false },
                { "name": "auth", "isMut": false, "isSigner": false },
                { "name": "signer", "isMut": true, "isSigner": true },
                { "name": "token_program", "isMut": false, "isSigner": false },
                { "name": "system_program", "isMut": false, "isSigner": false },
                { "name": "rent", "isMut": false, "isSigner": false }
            ],
            "args": [{ "name": "amount", "type": "u64" }]
        },
        // 👇 YENİ EKLENEN TRANSFER KOMUTU 👇
        {
            "name": "transfer_coffee",
            "accounts": [
                { "name": "from_account", "isMut": true, "isSigner": false },
                // 👇 YENİ EKLENENLER 👇
                { "name": "recipient_wallet", "isMut": false, "isSigner": false },
                { "name": "to_account", "isMut": true, "isSigner": false },
                { "name": "signer", "isMut": true, "isSigner": true },
                { "name": "system_program", "isMut": false, "isSigner": false }
            ],
            "args": [{ "name": "amount", "type": "u64" }]
        }
    ],
    "accounts": [
        {
            "name": "CoffeeAccount",
            "type": {
                "kind": "struct",
                "fields": [
                    { "name": "authority", "type": "publicKey" },
                    { "name": "encrypted_balance", "type": "u64" }
                ]
            }
        }
    ]
};

const programId = new PublicKey("74zHmDwyinhQoyyDHjnfzuGRi5RQWRZXgHkdtGySpRsn");

export const getProgram = (connection: Connection, wallet: any) => {
    const providerWallet = wallet?.publicKey ? wallet : {
        publicKey: new PublicKey("11111111111111111111111111111111"),
        signTransaction: () => Promise.reject(),
        signAllTransactions: () => Promise.reject(),
    };

    const provider = new AnchorProvider(connection, providerWallet, {
        preflightCommitment: "processed",
    });
    setProvider(provider);

    return new Program(IDL_JSON as any, programId, provider);
};