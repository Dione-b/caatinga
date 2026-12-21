import { defineConfig } from "@caatinga/core";

export default defineConfig({
  project: "doom-valt",
  defaultNetwork: "mainnet",
  contracts: {
    doom_valt: {
      path: "./contracts/doom_valt",
      wasm: "./contracts/doom_valt/target/wasm32v1-none/release/doom_valt.wasm",
      // Underlying asset: the native XLM Stellar Asset Contract (mainnet).
      deployArgs: { asset: "CAS3J7GYLGXMF6TDJBBYYSE3HQ6BBSMLNUQ34T6TZMYMW2EVH34XOWMA" },
    },
  },
  networks: {
    testnet: {
      rpcUrl: "https://soroban-testnet.stellar.org",
      networkPassphrase: "Test SDF Network ; September 2015",
    },
    mainnet: {
      rpcUrl: "https://mainnet.sorobanrpc.com",
      networkPassphrase: "Public Global Stellar Network ; September 2015",
    },
  },
  frontend: {
    framework: "vite-react",
    // Written on `ctg deploy` / `ctg sync-env`; read by src/network.ts.
    envFile: ".env.local",
    env: {
      network: "VITE_CAATINGA_NETWORK",
      rpcUrl: "VITE_CAATINGA_RPC_URL",
      networkPassphrase: "VITE_CAATINGA_NETWORK_PASSPHRASE",
    },
    bindingsOutput: "./src/contracts/generated",
  },
  postDeployRead: [
    {
      contract: "doom_valt",
      method: "total_assets",
      kind: "read" as const,
      args: {},
      expect: { matcher: "reachable" as const },
    },
  ],
  smoke: {
    useFreshSymbol: false,
    reads: [
      {
        contract: "doom_valt",
        method: "total_assets",
        expect: { matcher: "reachable" as const },
      },
    ],
  },
});
