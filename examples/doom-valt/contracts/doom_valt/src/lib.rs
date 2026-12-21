// SPDX-License-Identifier: MIT
//! DoomValt: a minimal 1:1 vault over one Stellar asset (native XLM on mainnet).
//! Depositing N asset units mints N DV shares; shares are transferable and
//! redeemable for the same amount of the asset. Kept tiny on purpose: mainnet
//! upload fees scale with WASM size.
#![no_std]

use soroban_sdk::{contract, contractimpl, symbol_short, token, Address, Env};

// Storage keys: a balance is keyed by the holder's Address, an allowance by
// (owner, spender), and the underlying asset by the symbol "asset".

fn get<K: soroban_sdk::IntoVal<Env, soroban_sdk::Val>>(e: &Env, k: &K) -> i128 {
    e.storage().persistent().get(k).unwrap_or(0)
}

fn put<K: soroban_sdk::IntoVal<Env, soroban_sdk::Val>>(e: &Env, k: &K, v: i128) {
    e.storage().persistent().set(k, &v);
}

/// Panics unless 0 < amount <= available.
fn check(amount: i128, available: i128) {
    if amount <= 0 || available < amount {
        panic!();
    }
}

fn xlm(e: &Env) -> token::Client<'_> {
    let a: Address = e.storage().instance().get(&symbol_short!("asset")).unwrap();
    token::Client::new(e, &a)
}

fn move_shares(e: &Env, from: &Address, to: &Address, amount: i128) {
    let fb = get(e, from);
    check(amount, fb);
    put(e, from, fb - amount);
    put(e, to, get(e, to) + amount);
}

#[contract]
pub struct DoomValt;

#[contractimpl]
impl DoomValt {
    pub fn __constructor(e: Env, asset: Address) {
        e.storage().instance().set(&symbol_short!("asset"), &asset);
    }

    /// Moves `amount` of the asset from `from` into the vault and mints `amount` DV to `from`.
    pub fn deposit(e: Env, from: Address, amount: i128) {
        from.require_auth();
        check(amount, amount);
        xlm(&e).transfer(&from, &e.current_contract_address(), &amount);
        put(&e, &from, get(&e, &from) + amount);
    }

    /// Burns `amount` DV from `from` and sends `amount` of the asset back to `from`.
    pub fn withdraw(e: Env, from: Address, amount: i128) {
        from.require_auth();
        let b = get(&e, &from);
        check(amount, b);
        put(&e, &from, b - amount);
        xlm(&e).transfer(&e.current_contract_address(), &from, &amount);
    }

    /// Sends `amount` DV shares from `from` to `to`.
    pub fn transfer(e: Env, from: Address, to: Address, amount: i128) {
        from.require_auth();
        move_shares(&e, &from, &to, amount);
    }

    /// Lets `spender` move up to `amount` of `owner`'s DV shares.
    pub fn approve(e: Env, owner: Address, spender: Address, amount: i128) {
        owner.require_auth();
        put(&e, &(owner, spender), amount);
    }

    /// `spender` moves `amount` of `owner`'s DV shares to `to`, using its allowance.
    pub fn transfer_from(e: Env, spender: Address, owner: Address, to: Address, amount: i128) {
        spender.require_auth();
        let k = (owner.clone(), spender);
        let a = get(&e, &k);
        check(amount, a);
        put(&e, &k, a - amount);
        move_shares(&e, &owner, &to, amount);
    }

    /// DV shares held by `id` (equal to the asset it can withdraw).
    pub fn balance(e: Env, id: Address) -> i128 {
        get(&e, &id)
    }

    /// Asset units held by the vault.
    pub fn total_assets(e: Env) -> i128 {
        xlm(&e).balance(&e.current_contract_address())
    }
}
