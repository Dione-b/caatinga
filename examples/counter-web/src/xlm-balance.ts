const TESTNET_HORIZON_URL = "https://horizon-testnet.stellar.org";

type HorizonAccount = {
  balances: { asset_type: string; balance: string }[];
};

/** Returns the native balance, or null if the account does not exist on Testnet. */
export async function loadTestnetXlmBalance(
  publicKey: string,
  signal: AbortSignal
): Promise<string | null> {
  const response = await fetch(`${TESTNET_HORIZON_URL}/accounts/${encodeURIComponent(publicKey)}`, {
    signal,
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Horizon returned HTTP ${response.status}`);

  const account: HorizonAccount = await response.json();
  const balance = account.balances.find(({ asset_type }) => asset_type === "native")?.balance;
  if (typeof balance !== "string")
    throw new Error("Horizon response is missing the native balance");

  return balance;
}
