# DoomValt on Stellar Mainnet

[DoomValt](../examples/doom-valt) is a Soroban dApp scaffolded with `ctg init` and deployed with `ctg deploy --network mainnet`. Its contract is a minimal **1:1 vault over native XLM**: deposit N XLM and get N **DV** shares; shares can be transferred, delegated with an allowance, and withdrawn for the same amount of XLM.

> **About the name:** "Doom" is a nod to the Avengers movie *Avengers: Doomsday*, which came out this week. It is just a fun project name: the vault has nothing to do with doom, and it is not affiliated with Marvel.

- **Contract (mainnet):** `CA57AEB4FIYC4BSBTSIZSY3SPBK253BOP2QNZVF5QQBYSABYGGTENW4B` ([stellar.expert](https://stellar.expert/explorer/public/contract/CA57AEB4FIYC4BSBTSIZSY3SPBK253BOP2QNZVF5QQBYSABYGGTENW4B))
- **Underlying asset:** XLM Stellar Asset Contract `CAS3J7GYLGXMF6TDJBBYYSE3HQ6BBSMLNUQ34T6TZMYMW2EVH34XOWMA` (constructor argument, set in [`caatinga.config.ts`](../examples/doom-valt/caatinga.config.ts))
- **Contract source:** [`contracts/doom_valt/src/lib.rs`](../examples/doom-valt/contracts/doom_valt/src/lib.rs)
- **Deployment record:** [`caatinga.artifacts.json`](../examples/doom-valt/caatinga.artifacts.json)

> **Why so small?** The first version used the OpenZeppelin fungible vault (34 KB WASM). On mainnet, uploading it cost ~34.6 XLM in resource fees. The hand-written version is 3.3 KB and cost ~5.8 XLM to upload. It keeps the vault semantics with 1:1 shares, so no share-price math is needed.

## Where the frontend calls the contract

Everything happens on one screen, the **DoomValt (DV)** card ([`src/components/VaultCard.tsx`](../examples/doom-valt/src/components/VaultCard.tsx)), shown once a wallet is connected. Each button signs **one** mainnet transaction with the connected wallet (Freighter or another wallet from Stellar Wallets Kit). It goes through the Caatinga client, `caatingaClient.contract("doom_valt").invoke(...)` ([VaultCard.tsx:87](../examples/doom-valt/src/components/VaultCard.tsx#L87)), which uses the bindings that `ctg deploy` generated. The amount comes from the **Amount** field (XLM or DV, 7 decimals). The address comes from the **Recipient / spender** field (empty means your own address).

| #   | Function                                    | What it does                                                                                                                                                                          | Button                                                                                                      | Arguments built at                                                         | Transaction                                                                                                             |
| --- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| 1   | `deposit(from, amount)`                     | Moves `amount` XLM from your wallet into the vault and credits you `amount` DV.                                                                                                       | **Deposit XLM**, [VaultCard.tsx:125](../examples/doom-valt/src/components/VaultCard.tsx#L125)               | [VaultCard.tsx:76](../examples/doom-valt/src/components/VaultCard.tsx#L76) | [05e13733…](https://stellar.expert/explorer/public/tx/05e137338798cfe023636d5fccf9e71b0efa083a60dbb5a46459b18073cb1fea) |
| 2   | `withdraw(from, amount)`                    | Burns `amount` of your DV and sends you `amount` XLM.                                                                                                                                 | **Withdraw XLM**, [VaultCard.tsx:128](../examples/doom-valt/src/components/VaultCard.tsx#L128)              | [VaultCard.tsx:78](../examples/doom-valt/src/components/VaultCard.tsx#L78) | [a35ab51d…](https://stellar.expert/explorer/public/tx/a35ab51d3dcf50cc48b2432933ea8d6b00b6f92d6f7274f4c247a5c8e9f040ed) |
| 3   | `transfer(from, to, amount)`                | Sends `amount` DV to the recipient.                                                                                                                                                   | **Transfer DV**, [VaultCard.tsx:131](../examples/doom-valt/src/components/VaultCard.tsx#L131)               | [VaultCard.tsx:80](../examples/doom-valt/src/components/VaultCard.tsx#L80) | [6c42f3ba…](https://stellar.expert/explorer/public/tx/6c42f3ba1b0303be8e0d0625ca4805670e8eab4cc2fb65c4942040460e8d85ab) |
| 4   | `approve(owner, spender, amount)`           | Lets the spender move up to `amount` of your DV.                                                                                                                                      | **Approve DV**, [VaultCard.tsx:134](../examples/doom-valt/src/components/VaultCard.tsx#L134)                | [VaultCard.tsx:82](../examples/doom-valt/src/components/VaultCard.tsx#L82) | [7e4d50f5…](https://stellar.expert/explorer/public/tx/7e4d50f591272e901818fdaf10c0a8d6de0d2d3f349e261a27472f9f3c8e8791) |
| 5   | `transfer_from(spender, owner, to, amount)` | As spender, moves `amount` DV from the owner using the allowance. In the demo, owner, spender and receiver are all your address, so run **Approve DV** with an empty recipient first. | **Transfer from (allowance)**, [VaultCard.tsx:137](../examples/doom-valt/src/components/VaultCard.tsx#L137) | [VaultCard.tsx:84](../examples/doom-valt/src/components/VaultCard.tsx#L84) | [7fb50c1e…](https://stellar.expert/explorer/public/tx/7fb50c1e258a3c6978c076e44ff3bf84bd46c95830045450530db585a59ec637) |

The card also reads `balance(id)` and `total_assets()` (simulation only, no transaction) to show your DV and the XLM the vault holds ([VaultCard.tsx:49](../examples/doom-valt/src/components/VaultCard.tsx#L49)). After each transaction it lists a stellar.expert link to it.

## Try it yourself

You only need **Node.js 22+**, **git**, and the **[Freighter](https://www.freighter.app/)** browser extension. You do not need Caatinga, Rust or the Stellar CLI: the contract is already deployed, and its ID (in `caatinga.artifacts.json`) and its generated TypeScript bindings are committed. The app talks to mainnet by default.

```bash
git clone https://github.com/Dione-b/caatinga.git
cd caatinga/examples/doom-valt
npm install
npm run dev
```

1. Open the URL Vite prints (usually http://localhost:5173).
2. In Freighter, switch the network to **Mainnet** and use an account with a few XLM (each call costs a small fee).
3. Click **Connect wallet**. The DoomValt card shows your DV shares and the XLM the vault holds.
4. With the address field empty, try the buttons in this order. Each one opens Freighter to sign one transaction:
   - **Deposit XLM** with `1`
   - **Withdraw XLM** with `0.5`
   - **Transfer DV** with `0.2`
   - **Approve DV** with `0.2`
   - **Transfer from (allowance)** with `0.2`

   A link to each transaction on stellar.expert appears under the buttons. An amount larger than your DV balance makes the contract reject the call (`Error(WasmVm, InvalidAction)`).

### Rebuilding or redeploying (optional, needs Caatinga)

Only needed to change the contract. The CLI is a dev dependency, so `npx ctg` works after `npm install`. It also needs Rust with the `wasm32v1-none` target and the Stellar CLI.

```bash
npx ctg build doom_valt
npx ctg deploy doom_valt --network mainnet --source <identity>   # writes caatinga.artifacts.json + bindings
```
