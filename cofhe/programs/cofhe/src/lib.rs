use anchor_lang::prelude::*;
use anchor_spl::token::{self, Burn, Mint, MintTo, Token, TokenAccount};
use anchor_spl::associated_token::AssociatedToken;

declare_id!("J19Dv92y7Sx92himoXthpNjHSraAUyZsn9ML8s55gVnY");

#[program]
pub mod cofhe {
    use super::*;

    pub fn brew_coffee(ctx: Context<BrewCoffee>) -> Result<()> {
        // Program kendi yetkisini (PDA) kullanarak imzalar
        let seeds = &[b"authority".as_ref(), &[ctx.bumps.program_authority]];
        let signer = &[&seeds[..]];

        let cpi_accounts = MintTo {
            mint: ctx.accounts.mint.to_account_info(),
            to: ctx.accounts.user_token_account.to_account_info(),
            authority: ctx.accounts.program_authority.to_account_info(),
        };
        
        let cpi_program = ctx.accounts.token_program.to_account_info();
        let cpi_ctx = CpiContext::new_with_signer(cpi_program, cpi_accounts, signer);

        // 100 Token Bas (9 Decimal varsayımıyla)
        token::mint_to(cpi_ctx, 100 * 1_000_000_000)?;
        
        msg!("Kullanıcıya 100 Kahve Tokenı hediye edildi! ☕");
        Ok(())
    }

    pub fn open_shop(ctx: Context<OpenShop>) -> Result<()> {
        let account = &mut ctx.accounts.coffee_account;
        account.authority = ctx.accounts.signer.key();
        account.balance = Vec::new();
        Ok(())
    }

    pub fn deposit_token(ctx: Context<DepositToken>, amount: u64, ciphertext: Vec<u8>) -> Result<()> {
        //  Token Yak
        let cpi_accounts = Burn {
            mint: ctx.accounts.mint.to_account_info(),
            from: ctx.accounts.user_token_account.to_account_info(),
            authority: ctx.accounts.signer.to_account_info(),
        };
        let cpi_program = ctx.accounts.token_program.to_account_info();
        let cpi_ctx = CpiContext::new(cpi_program, cpi_accounts);
        token::burn(cpi_ctx, amount)?;

        // Bakiye Yaz
        let account = &mut ctx.accounts.coffee_account;
        account.balance = ciphertext;
        Ok(())
    }

   // Fonksiyon imzasını ve içini değiştir:
    pub fn transfer_coffee(ctx: Context<TransferCoffee>, from_ciphertext: Vec<u8>, to_ciphertext: Vec<u8>) -> Result<()> {
        
        // GÖNDERENİN Bakiyesini Güncelle Azalt
        let from_account = &mut ctx.accounts.from_account;
        from_account.balance = from_ciphertext;

        // ALICININ Bakiyesini Güncelle Artır
        let to_account = &mut ctx.accounts.to_account;
        
        if to_account.authority == Pubkey::default() {
            to_account.authority = ctx.accounts.to_wallet.key();
            msg!("Yeni dükkan oluşturuldu.");
        }

        to_account.balance = to_ciphertext;
        
        msg!("Transfer Tamamlandı: Biri azaldı, biri arttı.");
        Ok(())
    }
}


#[derive(Accounts)]
pub struct BrewCoffee<'info> {
    #[account(mut)]
    pub mint: Account<'info, Mint>,
    
    #[account(
        init_if_needed,
        payer = signer,
        associated_token::mint = mint,
        associated_token::authority = signer
    )]
    pub user_token_account: Account<'info, TokenAccount>,

    #[account(
        seeds = [b"authority"], 
        bump
    )]
    pub program_authority: UncheckedAccount<'info>,

    #[account(mut)]
    pub signer: Signer<'info>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, anchor_spl::associated_token::AssociatedToken>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct OpenShop<'info> {
    #[account(
        init, payer = signer, space = 8 + 32 + 1024, 
        seeds = [b"coffee_account", signer.key().as_ref()], bump
    )]
    pub coffee_account: Account<'info, CoffeeAccount>,
    #[account(mut)]
    pub signer: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct DepositToken<'info> {
    #[account(mut)]
    pub coffee_account: Account<'info, CoffeeAccount>,
    #[account(mut)]
    pub mint: Account<'info, Mint>,
    #[account(mut)]
    pub user_token_account: Account<'info, TokenAccount>,
    #[account(mut)]
    pub signer: Signer<'info>,
    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
pub struct TransferCoffee<'info> {
    #[account(mut)]
    pub from_account: Account<'info, CoffeeAccount>,
    #[account(
        init_if_needed, payer = signer, space = 8 + 32 + 1024,  
        seeds = [b"coffee_account", to_wallet.key().as_ref()], bump
    )]
    pub to_account: Account<'info, CoffeeAccount>,
    pub to_wallet: SystemAccount<'info>,
    #[account(mut)]
    pub signer: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[account]
pub struct CoffeeAccount {
    pub authority: Pubkey,
    pub balance: Vec<u8>, 
}