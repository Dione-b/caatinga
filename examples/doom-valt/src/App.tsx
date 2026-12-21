import { WalletProvider, useWallet } from "@caatinga/client/react";
import type { CaatingaArtifacts } from "@caatinga/core/browser";
import artifactsJson from "../caatinga.artifacts.json";
import { ContractNotDeployed } from "./components/ContractNotDeployed";
import { VaultCard } from "./components/VaultCard";
import { WalletButton } from "./components/WalletButton";
import { WalletModal } from "./components/WalletModal";
import { appNetwork } from "./network.js";
import { stellarWalletAdapter } from "./wallet.js";

const artifacts = artifactsJson as CaatingaArtifacts;
const counterContractId = artifacts.networks?.[appNetwork.name]?.contracts?.doom_valt?.contractId;
const isDeployed = Boolean(counterContractId);

function AppBody() {
  const { publicKey } = useWallet();

  return (
    <main className="app-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">Caatinga</p>
          <h1>doom-valt</h1>
        </div>
        <WalletButton />
      </header>

      {!isDeployed ? (
        <ContractNotDeployed />
      ) : publicKey ? (
        <VaultCard />
      ) : (
        <section className="counter-panel" aria-labelledby="connect-title">
          <div className="counter-panel__header">
            <div>
              <p className="eyebrow">Get started</p>
              <h2 id="connect-title">Connect your wallet</h2>
            </div>
            <span className="network-pill">{appNetwork.name}</span>
          </div>
          <p>Connect a Stellar wallet to deposit into and withdraw from the DoomValt vault.</p>
        </section>
      )}
    </main>
  );
}

export default function App() {
  return (
    // persist keeps the session across reloads; the provider silently
    // reconnects on mount (autoConnect defaults to true when persisting).
    <WalletProvider adapter={stellarWalletAdapter} options={{ persist: true }}>
      <AppBody />
      <WalletModal />
    </WalletProvider>
  );
}
