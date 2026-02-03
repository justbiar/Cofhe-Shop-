// programs/cofhe/src/inco.rs

use anchor_lang::prelude::*;

// Inco Gateway Program ID (Devnet)
// Bu adres Inco'nun Solana üzerindeki köprü programıdır.
pub mod inco_program {
    use super::*;
    declare_id!("IncoG11111111111111111111111111111111111111");
}

// Inco Gateway'e gönderilecek komutların listesi.
// Biz sadece 'Transfer' işlemini kullanacağız.
#[derive(AnchorSerialize, AnchorDeserialize)]
pub enum IncoInstruction {
    /// Şifreli bir bakiyeyi başka bir hesaba transfer et.
    Transfer {
        /// Gönderilecek şifreli miktar (Ciphertext)
        amount: Vec<u8>,
    },
    // Diğer işlemler (Mint, Burn vs.) burada olabilir ama şimdilik lazım değil.
}

// CPI (Cross-Program Invocation) yaparken Inco'nun beklediği hesap sırası.
#[derive(Accounts)]
pub struct Transfer<'info> {
    /// Gönderenin şifreli hesabı (Senin CoffeeAccount'un)
    #[account(mut)]
    pub from: AccountInfo<'info>,
    
    /// Alıcının şifreli hesabı (Diğer CoffeeAccount)
    #[account(mut)]
    pub to: AccountInfo<'info>,
    
    /// İşlemi imzalayan yetkili (Gönderen cüzdan)
    pub authority: Signer<'info>,
}