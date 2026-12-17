#![no_std]
use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype,
    crypto::bls12_381::{
        Bls12381Fr as Fr, Bls12381G1Affine as G1Affine, Bls12381G2Affine as G2Affine,
    },
    vec, Address, Bytes, BytesN, Env, Vec, U256,
};

/// BLS12-381 scalar field order `r`, big-endian.
/// r = 0x73eda753299d7d483339d80809a1d80553bda402fffe5bfeffffffff00000001
const FR_MODULUS_BE: [u8; 32] = [
    0x73, 0xed, 0xa7, 0x53, 0x29, 0x9d, 0x7d, 0x48, 0x33, 0x39, 0xd8, 0x08, 0x09, 0xa1, 0xd8, 0x05,
    0x53, 0xbd, 0xa4, 0x02, 0xff, 0xfe, 0x5b, 0xfe, 0xff, 0xff, 0xff, 0xff, 0x00, 0x00, 0x00, 0x01,
];

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Groth16Error {
    /// The verification key does not match the number of public signals.
    MalformedVerifyingKey = 0,
    /// The contract has no admin, so it cannot be upgraded.
    AdminNotSet = 1,
    /// A public signal is `>= r`, so it is not the canonical encoding of a
    /// field element.
    NonCanonicalSignal = 2,
}

#[derive(Clone)]
#[contracttype]
enum DataKey {
    Admin,
}

#[derive(Clone)]
#[contracttype]
pub struct VerificationKey {
    pub alpha: G1Affine,
    pub beta: G2Affine,
    pub gamma: G2Affine,
    pub delta: G2Affine,
    pub ic: Vec<G1Affine>,
}

#[derive(Clone)]
#[contracttype]
pub struct Proof {
    pub a: G1Affine,
    pub b: G2Affine,
    pub c: G1Affine,
}

#[contract]
pub struct Groth16Verifier;

#[contractimpl]
impl Groth16Verifier {
    /// Stores the account allowed to call `upgrade`. Caatinga passes the
    /// deploying identity through `deployArgs: { admin: "${source.address}" }`.
    pub fn __constructor(env: Env, admin: Address) {
        env.storage().instance().set(&DataKey::Admin, &admin);
    }

    /// Returns the account allowed to call `upgrade`.
    pub fn admin(env: Env) -> Result<Address, Groth16Error> {
        env.storage()
            .instance()
            .get(&DataKey::Admin)
            .ok_or(Groth16Error::AdminNotSet)
    }

    /// Replaces the contract WASM in place, keeping the contract ID. Only the
    /// admin may call it; `ctg upgrade verifier` invokes it after
    /// `ctg zk build --embed-vk` changes the embedded verification key.
    pub fn upgrade(env: Env, new_wasm_hash: BytesN<32>) -> Result<(), Groth16Error> {
        Self::admin(env.clone())?.require_auth();
        env.deployer().update_current_contract_wasm(new_wasm_hash);
        Ok(())
    }

    pub fn verify_proof(
        env: Env,
        vk: VerificationKey,
        proof: Proof,
        pub_signals: Vec<U256>,
    ) -> Result<bool, Groth16Error> {
        Self::verify_with_vk(env, vk, proof, pub_signals)
    }

    /// Verifies with the verification key baked into the contract by
    /// `ctg zk build --embed-vk`, which overwrites `src/vk.rs`.
    ///
    /// Prefer this once a circuit is frozen: it removes the VK argument from
    /// every transaction and makes the deployed contract self-contained. Use
    /// `verify_proof` instead while a circuit is still changing.
    pub fn verify_proof_embedded(
        env: Env,
        proof: Proof,
        pub_signals: Vec<U256>,
    ) -> Result<bool, Groth16Error> {
        let (alpha, beta, gamma, delta, ic) = vk::embedded_vk(&env);
        let vk = VerificationKey {
            alpha,
            beta,
            gamma,
            delta,
            ic,
        };
        Self::verify_with_vk(env, vk, proof, pub_signals)
    }

    /// Public signals arrive as raw `U256` values (the same `u256` the contract
    /// spec exposes for `Fr`) so they can be range-checked before use. Taking
    /// `Fr` directly would reduce them modulo `r` during deserialization, and a
    /// proof for `x` would also verify for `x + r`.
    fn verify_with_vk(
        env: Env,
        vk: VerificationKey,
        proof: Proof,
        pub_signals: Vec<U256>,
    ) -> Result<bool, Groth16Error> {
        let bls = env.crypto().bls12_381();

        if pub_signals.len() + 1 != vk.ic.len() {
            return Err(Groth16Error::MalformedVerifyingKey);
        }

        let modulus = U256::from_be_bytes(&env, &Bytes::from_array(&env, &FR_MODULUS_BE));
        if pub_signals.iter().any(|s| s >= modulus) {
            return Err(Groth16Error::NonCanonicalSignal);
        }

        let mut vk_x = vk.ic.get(0).unwrap();
        for (s, v) in pub_signals.iter().zip(vk.ic.iter().skip(1)) {
            let prod = bls.g1_mul(&v, &Fr::from_u256(s));
            vk_x = bls.g1_add(&vk_x, &prod);
        }

        let neg_a = -proof.a;
        let vp1 = vec![&env, neg_a, vk.alpha, vk_x, proof.c];
        let vp2 = vec![&env, proof.b, vk.beta, vk.gamma, vk.delta];

        Ok(bls.pairing_check(vp1, vp2))
    }
}

mod test;
mod vk;
