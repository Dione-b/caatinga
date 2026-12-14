import { useEffect, useState } from "react";
import { loadTestnetXlmBalance } from "./xlm-balance.js";

export function XlmBalance({ publicKey }: { publicKey: string }) {
  const [balance, setBalance] = useState("Loading…");

  useEffect(() => {
    const controller = new AbortController();
    void loadTestnetXlmBalance(publicKey, controller.signal).then(
      (amount) => {
        if (controller.signal.aborted) return;
        setBalance(amount === null ? "Account not funded on Testnet" : `${amount} XLM`);
      },
      () => {
        if (!controller.signal.aborted) setBalance("Unavailable");
      }
    );
    return () => controller.abort();
  }, [publicKey]);

  return <span role="status">{balance}</span>;
}
