use anchor_lang::prelude::*;
use anchor_spl::token::{self, Burn, Mint, MintTo, Token, TokenAccount};
use anchor_spl::associated_token::AssociatedToken;
use inco_lightning::cpi::accounts::{Operation, Allow};
use inco_lightning::cpi::{e_add, e_sub, e_ge, e_select, new_euint128, as_euint128, allow};
use inco_lightning::types::Euint128;
use inco_lightning::ID as INCO_LIGHTNING_ID;
declare_id!("GCMPUNEvAR8WgaR9hsPiTrpMbiAZ1w2WgarxM8Rs7cyk");
#[repr(u8)]
#[derive(AnchorSerialize, AnchorDeserialize, Clone, PartialEq, Eq, Default)]
pub enum AccountState {
    #[default]
    Uninitialized = 0,
    Initialized = 1,
    Frozen = 2,
}
fn call_allow_from_remaining<'info>(
    inco_program: &AccountInfo<'info>,
    signer: &AccountInfo<'info>,
    system_program: &AccountInfo<'info>,
    remaining_accounts: &[AccountInfo<'info>],
    handle: Euint128,
    allowed_pubkey: Pubkey,
    account_offset: usize,
) -> Result<()> {
    if remaining_accounts.len() < account_offset + 2 {
        return Ok(()); 
    }
    let allowance_account = &remaining_accounts[account_offset];
    let allowed_address = &remaining_accounts[account_offset + 1];
    let cpi_ctx = CpiContext::new(
        inco_program.clone(),
        Allow {
            allowance_account: allowance_account.clone(),
            signer: signer.clone(),
            allowed_address: allowed_address.clone(),
            system_program: system_program.clone(),
        },
    );
    allow(cpi_ctx, handle.0, true, allowed_pubkey)?;
    Ok(())
}
#[program]
pub mod cofhe {
    use super::*;
    pub fn brew_coffee(ctx: Context<BrewCoffee>) -> Result<()> {
        let seeds = &[b"authority".as_ref(), &[ctx.bumps.program_authority]];
        let signer = &[&seeds[..]];
        let cpi_accounts = MintTo {
            mint: ctx.accounts.mint.to_account_info(),
            to: ctx.accounts.user_token_account.to_account_info(),
            authority: ctx.accounts.program_authority.to_account_info(),
        };
        let cpi_program = ctx.accounts.token_program.to_account_info();
        let cpi_ctx = CpiContext::new_with_signer(cpi_program, cpi_accounts, signer);
        token::mint_to(cpi_ctx, 100 * 1_000_000_000)?;
        msg!("☕ Minted 100 COFFEE tokens to user!");
        Ok(())
    }
    pub fn initialize_account(ctx: Context<InitializeAccount>) -> Result<()> {
        let account = &mut ctx.accounts.coffee_account;
        require!(account.state == AccountState::Uninitialized, CofheError::AlreadyInitialized);
        account.owner = ctx.accounts.owner.key();
        let inco = ctx.accounts.inco_lightning_program.to_account_info();
        let signer = ctx.accounts.payer.to_account_info();
        let cpi_ctx = CpiContext::new(inco.clone(), Operation { signer: signer.clone() });
        let zero_balance = as_euint128(cpi_ctx, 0)?;
        account.amount = zero_balance;
        account.state = AccountState::Initialized;
        msg!("✅ Initialized confidential account for {}", account.owner);
        Ok(())
    }
    pub fn shield<'info>(
        ctx: Context<'_, '_, '_, 'info, Shield<'info>>,
        ciphertext: Vec<u8>,
        input_type: u8,
        public_amount: u64,
    ) -> Result<()> {
        let account = &mut ctx.accounts.coffee_account;
        require!(account.state == AccountState::Initialized, CofheError::UninitializedState);
        require!(account.owner == ctx.accounts.authority.key(), CofheError::OwnerMismatch);
        let burn_accounts = Burn {
            mint: ctx.accounts.mint.to_account_info(),
            from: ctx.accounts.user_token_account.to_account_info(),
            authority: ctx.accounts.authority.to_account_info(),
        };
        let cpi_ctx = CpiContext::new(ctx.accounts.token_program.to_account_info(), burn_accounts);
        token::burn(cpi_ctx, public_amount)?;
        msg!("🔥 Burned {} public tokens", public_amount);
        let inco = ctx.accounts.inco_lightning_program.to_account_info();
        let signer = ctx.accounts.authority.to_account_info();
        let cpi_ctx2 = CpiContext::new(inco.clone(), Operation { signer: signer.clone() });
        let encrypted_amount = new_euint128(cpi_ctx2, ciphertext, input_type)?;
        let cpi_ctx3 = CpiContext::new(inco.clone(), Operation { signer: signer.clone() });
        let new_balance = e_add(cpi_ctx3, account.amount, encrypted_amount, 0u8)?;
        account.amount = new_balance;
        if ctx.remaining_accounts.len() >= 2 {
            call_allow_from_remaining(
                &inco,
                &signer,
                &ctx.accounts.system_program.to_account_info(),
                ctx.remaining_accounts,
                new_balance,
                account.owner,
                0,
            )?;
        }
        msg!("🔐 Shielded {} tokens to encrypted balance", public_amount);
        Ok(())
    }
    pub fn transfer<'info>(
        ctx: Context<'_, '_, '_, 'info, Transfer<'info>>,
        ciphertext: Vec<u8>,
        input_type: u8,
    ) -> Result<()> {
        let source = &mut ctx.accounts.source;
        let destination = &mut ctx.accounts.destination;
        require!(source.state == AccountState::Initialized, CofheError::UninitializedState);
        require!(destination.state == AccountState::Initialized, CofheError::UninitializedState);
        require!(source.owner == ctx.accounts.authority.key(), CofheError::OwnerMismatch);
        if source.key() == destination.key() {
            msg!("Self-transfer detected, no-op");
            return Ok(());
        }
        let inco = ctx.accounts.inco_lightning_program.to_account_info();
        let signer = ctx.accounts.authority.to_account_info();
        let cpi_ctx = CpiContext::new(inco.clone(), Operation { signer: signer.clone() });
        let amount = new_euint128(cpi_ctx, ciphertext, input_type)?;
        let cpi_ctx2 = CpiContext::new(inco.clone(), Operation { signer: signer.clone() });
        let has_sufficient = e_ge(cpi_ctx2, source.amount, amount, 0u8)?;
        let cpi_ctx3 = CpiContext::new(inco.clone(), Operation { signer: signer.clone() });
        let zero_value = as_euint128(cpi_ctx3, 0)?;
        let cpi_ctx4 = CpiContext::new(inco.clone(), Operation { signer: signer.clone() });
        let transfer_amount = e_select(cpi_ctx4, has_sufficient, amount, zero_value, 0u8)?;
        let cpi_ctx5 = CpiContext::new(inco.clone(), Operation { signer: signer.clone() });
        let new_source_balance = e_sub(cpi_ctx5, source.amount, transfer_amount, 0u8)?;
        source.amount = new_source_balance;
        let cpi_ctx6 = CpiContext::new(inco.clone(), Operation { signer: signer.clone() });
        let new_dest_balance = e_add(cpi_ctx6, destination.amount, transfer_amount, 0u8)?;
        destination.amount = new_dest_balance;
        if ctx.remaining_accounts.len() >= 2 {
            call_allow_from_remaining(
                &inco, &signer,
                &ctx.accounts.system_program.to_account_info(),
                ctx.remaining_accounts,
                new_source_balance, source.owner, 0,
            )?;
        }
        if ctx.remaining_accounts.len() >= 4 {
            call_allow_from_remaining(
                &inco, &signer,
                &ctx.accounts.system_program.to_account_info(),
                ctx.remaining_accounts,
                new_dest_balance, destination.owner, 2,
            )?;
        }
        msg!("🔄 Confidential transfer completed");
        Ok(())
    }
    pub fn unshield<'info>(
        ctx: Context<'_, '_, '_, 'info, Unshield<'info>>,
        ciphertext: Vec<u8>,
        input_type: u8,
    ) -> Result<()> {
        let account = &mut ctx.accounts.coffee_account;
        require!(account.state == AccountState::Initialized, CofheError::UninitializedState);
        require!(account.owner == ctx.accounts.authority.key(), CofheError::OwnerMismatch);
        let inco = ctx.accounts.inco_lightning_program.to_account_info();
        let signer = ctx.accounts.authority.to_account_info();
        let cpi_ctx = CpiContext::new(inco.clone(), Operation { signer: signer.clone() });
        let amount = new_euint128(cpi_ctx, ciphertext, input_type)?;
        let cpi_ctx2 = CpiContext::new(inco.clone(), Operation { signer: signer.clone() });
        let has_sufficient = e_ge(cpi_ctx2, account.amount, amount, 0u8)?;
        let cpi_ctx3 = CpiContext::new(inco.clone(), Operation { signer: signer.clone() });
        let zero_value = as_euint128(cpi_ctx3, 0)?;
        let cpi_ctx4 = CpiContext::new(inco.clone(), Operation { signer: signer.clone() });
        let burn_amount = e_select(cpi_ctx4, has_sufficient, amount, zero_value, 0u8)?;
        let cpi_ctx5 = CpiContext::new(inco.clone(), Operation { signer: signer.clone() });
        let new_balance = e_sub(cpi_ctx5, account.amount, burn_amount, 0u8)?;
        account.amount = new_balance;
        if ctx.remaining_accounts.len() >= 2 {
            call_allow_from_remaining(
                &inco, &signer,
                &ctx.accounts.system_program.to_account_info(),
                ctx.remaining_accounts,
                new_balance, account.owner, 0,
            )?;
        }
        msg!("🔓 Unshield requested, await decryption callback for public mint");
        Ok(())
    }
    pub fn grant_decrypt_access<'info>(
        ctx: Context<'_, '_, '_, 'info, GrantDecryptAccess<'info>>,
    ) -> Result<()> {
        let account = &ctx.accounts.coffee_account;
        require!(account.state == AccountState::Initialized, CofheError::UninitializedState);
        require!(account.owner == ctx.accounts.authority.key(), CofheError::OwnerMismatch);
        if ctx.remaining_accounts.len() >= 2 {
            call_allow_from_remaining(
                &ctx.accounts.inco_lightning_program.to_account_info(),
                &ctx.accounts.authority.to_account_info(),
                &ctx.accounts.system_program.to_account_info(),
                ctx.remaining_accounts,
                account.amount,
                account.owner,
                0,
            )?;
            msg!("✅ Granted decrypt access for balance handle to {}", account.owner);
        } else {
            msg!("❌ Missing remaining_accounts for allowance");
            return Err(CofheError::MissingAllowanceAccounts.into());
        }
        Ok(())
    }
}
#[account]
pub struct CoffeeAccount {
    pub owner: Pubkey,
    pub amount: Euint128,
    pub state: AccountState,
}
impl CoffeeAccount {
    pub const LEN: usize = 8 + 32 + 16 + 1;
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
    #[account(seeds = [b"authority"], bump)]
    /// CHECK: Program authority PDA for mint CPI
    pub program_authority: UncheckedAccount<'info>,
    #[account(mut)]
    pub signer: Signer<'info>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}
#[derive(Accounts)]
pub struct InitializeAccount<'info> {
    #[account(
        init,
        payer = payer,
        space = CoffeeAccount::LEN,
        seeds = [b"coffee_account", owner.key().as_ref()],
        bump
    )]
    pub coffee_account: Account<'info, CoffeeAccount>,
    pub owner: SystemAccount<'info>,
    #[account(mut)]
    pub payer: Signer<'info>,
    /// CHECK: Inco Lightning program
    #[account(address = INCO_LIGHTNING_ID)]
    pub inco_lightning_program: AccountInfo<'info>,
    pub system_program: Program<'info, System>,
}
#[derive(Accounts)]
pub struct Shield<'info> {
    #[account(
        mut,
        constraint = coffee_account.state == AccountState::Initialized @ CofheError::UninitializedState,
        constraint = coffee_account.owner == authority.key() @ CofheError::OwnerMismatch,
    )]
    pub coffee_account: Account<'info, CoffeeAccount>,
    #[account(mut)]
    pub mint: Account<'info, Mint>,
    #[account(
        mut,
        constraint = user_token_account.owner == authority.key(),
        constraint = user_token_account.mint == mint.key(),
    )]
    pub user_token_account: Account<'info, TokenAccount>,
    #[account(mut)]
    pub authority: Signer<'info>,
    /// CHECK: Inco Lightning program
    #[account(address = INCO_LIGHTNING_ID)]
    pub inco_lightning_program: AccountInfo<'info>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}
#[derive(Accounts)]
pub struct Transfer<'info> {
    #[account(
        mut,
        constraint = source.state == AccountState::Initialized @ CofheError::UninitializedState,
    )]
    pub source: Account<'info, CoffeeAccount>,
    #[account(
        mut,
        constraint = destination.state == AccountState::Initialized @ CofheError::UninitializedState,
    )]
    pub destination: Account<'info, CoffeeAccount>,
    #[account(mut)]
    pub authority: Signer<'info>,
    /// CHECK: Inco Lightning program
    #[account(address = INCO_LIGHTNING_ID)]
    pub inco_lightning_program: AccountInfo<'info>,
    pub system_program: Program<'info, System>,
}
#[derive(Accounts)]
pub struct Unshield<'info> {
    #[account(
        mut,
        constraint = coffee_account.state == AccountState::Initialized @ CofheError::UninitializedState,
        constraint = coffee_account.owner == authority.key() @ CofheError::OwnerMismatch,
    )]
    pub coffee_account: Account<'info, CoffeeAccount>,
    #[account(mut)]
    pub authority: Signer<'info>,
    /// CHECK: Inco Lightning program
    #[account(address = INCO_LIGHTNING_ID)]
    pub inco_lightning_program: AccountInfo<'info>,
    pub system_program: Program<'info, System>,
}
#[derive(Accounts)]
pub struct GrantDecryptAccess<'info> {
    #[account(
        constraint = coffee_account.state == AccountState::Initialized @ CofheError::UninitializedState,
        constraint = coffee_account.owner == authority.key() @ CofheError::OwnerMismatch,
    )]
    pub coffee_account: Account<'info, CoffeeAccount>,
    #[account(mut)]
    pub authority: Signer<'info>,
    /// CHECK: Inco Lightning program
    #[account(address = INCO_LIGHTNING_ID)]
    pub inco_lightning_program: AccountInfo<'info>,
    pub system_program: Program<'info, System>,
}
#[error_code]
pub enum CofheError {
    #[msg("Account is already initialized")]
    AlreadyInitialized,
    #[msg("Account is not initialized")]
    UninitializedState,
    #[msg("Owner does not match")]
    OwnerMismatch,
    #[msg("Insufficient funds")]
    InsufficientFunds,
    #[msg("Missing allowance accounts in remaining_accounts")]
    MissingAllowanceAccounts,
}