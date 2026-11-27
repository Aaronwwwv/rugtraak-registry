use anchor_lang::prelude::*;

declare_id!("6ndvdRezkGR6sEf75j8PnAfeJ6ddjwT5PeXfGSuSMM6L");

/// RUGTRAAK rug registry.
///
/// A public, append-only record of tokens that the RUGTRAAK watcher saw die after a tracked
/// wallet bought them, and of the wallets linked to those tokens. Each record stores the rule
/// that fired, the measured numbers and two pointers to the evidence: the signature of the
/// mainnet transaction that triggered the alert, and a SHA-256 hash of the off-chain data row.
/// A record states an observed pattern. It is not a judgement of intent.
#[program]
pub mod rug_registry {
    use super::*;

    /// Creates the registry and makes the signer its authority (the only key that can attest).
    pub fn initialize(ctx: Context<Initialize>) -> Result<()> {
        let r = &mut ctx.accounts.registry;
        r.authority = ctx.accounts.authority.key();
        r.mint_count = 0;
        r.wallet_count = 0;
        r.link_count = 0;
        r.bump = ctx.bumps.registry;
        Ok(())
    }

    /// Records one dead token. Fails if this mint is already recorded (records are never overwritten).
    pub fn attest_mint(ctx: Context<AttestMint>, mint: Pubkey, args: MintAttestationArgs) -> Result<()> {
        require!(args.rule <= RULE_MANUAL_REVIEW, RegistryError::UnknownRule);
        require!(args.alert_mcap_usd > 0, RegistryError::InvalidValue);
        let now = Clock::get()?.unix_timestamp;
        let rec = &mut ctx.accounts.mint_record;
        rec.mint = mint;
        rec.rule = args.rule;
        rec.alert_mcap_usd = args.alert_mcap_usd;
        rec.ath_mcap_usd = args.ath_mcap_usd;
        rec.rug_threshold_usd = args.rug_threshold_usd;
        rec.minutes_to_death = args.minutes_to_death;
        rec.alert_tx = args.alert_tx;
        rec.evidence_hash = args.evidence_hash;
        rec.group_tag = args.group_tag;
        rec.attested_at = now;
        rec.revoked = false;
        rec.linked_wallets = 0;
        rec.bump = ctx.bumps.mint_record;
        let reg = &mut ctx.accounts.registry;
        reg.mint_count = reg.mint_count.checked_add(1).ok_or(RegistryError::Overflow)?;
        emit!(MintAttested { mint, rule: args.rule, evidence_hash: args.evidence_hash, attested_at: now });
        Ok(())
    }

    /// Creates the record of a wallet the first time it is linked to a recorded token.
    pub fn flag_wallet(ctx: Context<FlagWallet>, wallet: Pubkey) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let w = &mut ctx.accounts.wallet_record;
        w.wallet = wallet;
        w.linked_mints = 0;
        w.first_seen = now;
        w.last_seen = now;
        w.bump = ctx.bumps.wallet_record;
        let reg = &mut ctx.accounts.registry;
        reg.wallet_count = reg.wallet_count.checked_add(1).ok_or(RegistryError::Overflow)?;
        Ok(())
    }

    /// Links a wallet to a recorded token. The link account makes the same pair impossible to count twice.
    pub fn link_wallet(ctx: Context<LinkWallet>, wallet: Pubkey, mint: Pubkey) -> Result<()> {
        require!(!ctx.accounts.mint_record.revoked, RegistryError::Revoked);
        let now = Clock::get()?.unix_timestamp;
        let l = &mut ctx.accounts.link;
        l.wallet = wallet;
        l.mint = mint;
        l.linked_at = now;
        l.bump = ctx.bumps.link;
        let w = &mut ctx.accounts.wallet_record;
        w.linked_mints = w.linked_mints.checked_add(1).ok_or(RegistryError::Overflow)?;
        w.last_seen = now;
        let m = &mut ctx.accounts.mint_record;
        m.linked_wallets = m.linked_wallets.checked_add(1).ok_or(RegistryError::Overflow)?;
        let reg = &mut ctx.accounts.registry;
        reg.link_count = reg.link_count.checked_add(1).ok_or(RegistryError::Overflow)?;
        emit!(WalletLinked { wallet, mint, linked_at: now });
        Ok(())
    }

    /// Marks a record as withdrawn (for example after a data error). The record stays readable.
    pub fn revoke_mint(ctx: Context<RevokeMint>, _mint: Pubkey, reason_hash: [u8; 32]) -> Result<()> {
        let m = &mut ctx.accounts.mint_record;
        require!(!m.revoked, RegistryError::Revoked);
        m.revoked = true;
        m.revoke_reason_hash = reason_hash;
        emit!(MintRevoked { mint: m.mint, reason_hash });
        Ok(())
    }
}

/// Rule 0: RUGTRAAK watcher death rule v1. After the alert, the market cap fell to or below the
/// USD threshold stored in `rug_threshold_usd`, or the token stayed at the pump.fun bonding curve
/// floor. The v1 data row does not say which of the two fired.
pub const RULE_WATCHER_DEATH_V1: u8 = 0;
/// Rule 1: added by hand after a manual review of the on-chain history.
pub const RULE_MANUAL_REVIEW: u8 = 1;
/// Value of `minutes_to_death` when the time of death is unknown.
pub const UNKNOWN_MINUTES: u32 = u32::MAX;

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct MintAttestationArgs {
    pub rule: u8,
    pub alert_mcap_usd: u64,
    pub ath_mcap_usd: u64,
    pub rug_threshold_usd: u64,
    pub minutes_to_death: u32,
    /// Signature (64 bytes) of the mainnet transaction that triggered the alert.
    pub alert_tx: [u8; 64],
    /// SHA-256 of the canonical JSON of the off-chain data row.
    pub evidence_hash: [u8; 32],
    /// SHA-256 of the watcher group label (the label itself stays private).
    pub group_tag: [u8; 32],
}

#[account]
#[derive(InitSpace)]
pub struct Registry {
    pub authority: Pubkey,
    pub mint_count: u64,
    pub wallet_count: u64,
    pub link_count: u64,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct MintRecord {
    pub mint: Pubkey,
    pub rule: u8,
    pub alert_mcap_usd: u64,
    pub ath_mcap_usd: u64,
    pub rug_threshold_usd: u64,
    pub minutes_to_death: u32,
    pub alert_tx: [u8; 64],
    pub evidence_hash: [u8; 32],
    pub group_tag: [u8; 32],
    pub attested_at: i64,
    pub linked_wallets: u32,
    pub revoked: bool,
    pub revoke_reason_hash: [u8; 32],
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct WalletRecord {
    pub wallet: Pubkey,
    pub linked_mints: u32,
    pub first_seen: i64,
    pub last_seen: i64,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Link {
    pub wallet: Pubkey,
    pub mint: Pubkey,
    pub linked_at: i64,
    pub bump: u8,
}

#[derive(Accounts)]
pub struct Initialize<'info> {
    #[account(init, payer = authority, space = 8 + Registry::INIT_SPACE, seeds = [b"registry"], bump)]
    pub registry: Account<'info, Registry>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(mint: Pubkey)]
pub struct AttestMint<'info> {
    #[account(mut, seeds = [b"registry"], bump = registry.bump, has_one = authority @ RegistryError::NotAuthority)]
    pub registry: Account<'info, Registry>,
    #[account(init, payer = authority, space = 8 + MintRecord::INIT_SPACE, seeds = [b"mint", mint.as_ref()], bump)]
    pub mint_record: Account<'info, MintRecord>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(wallet: Pubkey)]
pub struct FlagWallet<'info> {
    #[account(mut, seeds = [b"registry"], bump = registry.bump, has_one = authority @ RegistryError::NotAuthority)]
    pub registry: Account<'info, Registry>,
    #[account(init, payer = authority, space = 8 + WalletRecord::INIT_SPACE, seeds = [b"wallet", wallet.as_ref()], bump)]
    pub wallet_record: Account<'info, WalletRecord>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(wallet: Pubkey, mint: Pubkey)]
pub struct LinkWallet<'info> {
    #[account(mut, seeds = [b"registry"], bump = registry.bump, has_one = authority @ RegistryError::NotAuthority)]
    pub registry: Account<'info, Registry>,
    #[account(mut, seeds = [b"wallet", wallet.as_ref()], bump = wallet_record.bump)]
    pub wallet_record: Account<'info, WalletRecord>,
    #[account(mut, seeds = [b"mint", mint.as_ref()], bump = mint_record.bump)]
    pub mint_record: Account<'info, MintRecord>,
    #[account(init, payer = authority, space = 8 + Link::INIT_SPACE, seeds = [b"link", wallet.as_ref(), mint.as_ref()], bump)]
    pub link: Account<'info, Link>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(mint: Pubkey)]
pub struct RevokeMint<'info> {
    #[account(seeds = [b"registry"], bump = registry.bump, has_one = authority @ RegistryError::NotAuthority)]
    pub registry: Account<'info, Registry>,
    #[account(mut, seeds = [b"mint", mint.as_ref()], bump = mint_record.bump)]
    pub mint_record: Account<'info, MintRecord>,
    pub authority: Signer<'info>,
}

#[event]
pub struct MintAttested { pub mint: Pubkey, pub rule: u8, pub evidence_hash: [u8; 32], pub attested_at: i64 }
#[event]
pub struct WalletLinked { pub wallet: Pubkey, pub mint: Pubkey, pub linked_at: i64 }
#[event]
pub struct MintRevoked { pub mint: Pubkey, pub reason_hash: [u8; 32] }

#[error_code]
pub enum RegistryError {
    #[msg("Only the registry authority can write")]
    NotAuthority,
    #[msg("Unknown rule id")]
    UnknownRule,
    #[msg("Invalid value")]
    InvalidValue,
    #[msg("Record is revoked")]
    Revoked,
    #[msg("Counter overflow")]
    Overflow,
}
