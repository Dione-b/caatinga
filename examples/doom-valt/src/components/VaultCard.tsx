import { useCallback, useEffect, useState } from "react";
import { caatingaClient } from "../caatinga.js";
import { formatCaatingaError } from "@caatinga/core/browser";
import { useWallet } from "@caatinga/client/react";
import { LoadingModal } from "./LoadingModal.js";
import { appNetwork } from "../network.js";

/** XLM and DV shares both use 7 decimals (decimals offset 0). */
const DECIMALS = 7;
const SCALE = 10n ** BigInt(DECIMALS);

function toUnits(value: string): bigint {
  const [whole = "0", frac = ""] = value.trim().split(".");
  const padded = (frac + "0".repeat(DECIMALS)).slice(0, DECIMALS);
  return BigInt(whole || "0") * SCALE + BigInt(padded || "0");
}

function fromUnits(value: bigint | null): string {
  if (value === null) return "—";
  const whole = value / SCALE;
  const frac = (value % SCALE).toString().padStart(DECIMALS, "0").replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : whole.toString();
}

function explorerTx(hash: string): string {
  const net = appNetwork.name === "mainnet" ? "public" : appNetwork.name;
  return `https://stellar.expert/explorer/${net}/tx/${hash}`;
}

type Action = "deposit" | "withdraw" | "transfer" | "approve" | "transfer_from";

export function VaultCard() {
  const { publicKey } = useWallet();
  const vault = caatingaClient.contract("doom_valt");
  const [amount, setAmount] = useState("1");
  const [recipient, setRecipient] = useState("");
  const [shares, setShares] = useState<bigint | null>(null);
  const [totalAssets, setTotalAssets] = useState<bigint | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastTx, setLastTx] = useState<{ action: Action; hash: string }[]>([]);

  const refresh = useCallback(async () => {
    if (!publicKey) return;
    setLoading(true);
    setError(null);
    try {
      const [balance, total] = await Promise.all([
        vault.read<bigint>("balance", { id: publicKey }),
        vault.read<bigint>("total_assets"),
      ]);
      setShares(BigInt(balance));
      setTotalAssets(BigInt(total));
    } catch (caught) {
      setError(formatCaatingaError(caught));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [publicKey]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  /** One signed mainnet transaction per vault function. */
  async function run(action: Action) {
    if (!publicKey) return;
    setLoading(true);
    setError(null);
    const units = toUnits(amount);
    const me = publicKey;
    const to = recipient.trim() || me;
    const args: Record<Action, Record<string, unknown>> = {
      // Deposit `amount` XLM into the vault, receive the same amount of DV shares.
      deposit: { from: me, amount: units },
      // Burn `amount` DV shares, get the same amount of XLM back.
      withdraw: { from: me, amount: units },
      // Send `amount` DV shares to the recipient (defaults to yourself).
      transfer: { from: me, to, amount: units },
      // Allow the spender (defaults to yourself) to move up to `amount` of your DV.
      approve: { owner: me, spender: to, amount: units },
      // As spender, move `amount` DV you were approved for from the owner (yourself) to you.
      transfer_from: { spender: me, owner: me, to: me, amount: units },
    };
    try {
      const result = await vault.invoke(action, args[action]);
      if (result.transactionHash) {
        setLastTx((current) => [{ action, hash: result.transactionHash! }, ...current]);
      }
      await refresh();
    } catch (caught) {
      setError(formatCaatingaError(caught));
      setLoading(false);
    }
  }

  return (
    <section className="counter-panel" aria-labelledby="vault-title">
      {loading ? <LoadingModal label="Working…" /> : null}

      <div className="counter-panel__header">
        <div>
          <p className="eyebrow">1:1 vault over XLM</p>
          <h2 id="vault-title">DoomValt (DV)</h2>
        </div>
        <span className="network-pill">{appNetwork.name}</span>
      </div>

      <p>
        Your shares: <strong>{fromUnits(shares)} DV</strong> · Vault holds:{" "}
        <strong>{fromUnits(totalAssets)} XLM</strong>
      </p>

      <label>
        Amount (XLM or DV)
        <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" />
      </label>
      <label>
        Recipient / spender (G… / C…, empty = yourself)
        <input value={recipient} onChange={(e) => setRecipient(e.target.value)} />
      </label>

      <div className="counter-actions">
        <button type="button" onClick={() => run("deposit")} disabled={loading}>
          Deposit XLM
        </button>
        <button type="button" onClick={() => run("withdraw")} disabled={loading}>
          Withdraw XLM
        </button>
        <button type="button" onClick={() => run("transfer")} disabled={loading}>
          Transfer DV
        </button>
        <button type="button" onClick={() => run("approve")} disabled={loading}>
          Approve DV
        </button>
        <button type="button" onClick={() => run("transfer_from")} disabled={loading}>
          Transfer from (allowance)
        </button>
        <button className="secondary-button" type="button" onClick={refresh} disabled={loading}>
          Refresh
        </button>
      </div>

      {lastTx.length ? (
        <ul>
          {lastTx.map((tx) => (
            <li key={tx.hash}>
              {tx.action}:{" "}
              <a href={explorerTx(tx.hash)} target="_blank" rel="noreferrer">
                {tx.hash.slice(0, 12)}…
              </a>
            </li>
          ))}
        </ul>
      ) : null}

      {error ? (
        <pre className="counter-error" role="alert">
          {error}
        </pre>
      ) : null}
    </section>
  );
}
