import { appNetwork } from "../network.js";

export function ContractNotDeployed() {
  return (
    <section className="doom_valt-panel" aria-labelledby="not-deployed-title">
      <div className="doom_valt-panel__header">
        <div>
          <p className="eyebrow">Get started</p>
          <h2 id="not-deployed-title">Contract not deployed</h2>
        </div>
        <span className="network-pill">{appNetwork.name}</span>
      </div>
      <p>
        The DoomValt contract has no on-chain ID yet, so the frontend can&apos;t read or update it.
        Build and deploy first — the dApp reads the contract ID from{" "}
        <code>caatinga.artifacts.json</code>. Deploy also generates TypeScript bindings
        automatically.
      </p>
      <pre className="doom_valt-error" role="note">
        {`npx ctg build    doom_valt
npx ctg deploy   doom_valt --network ${appNetwork.name} --source <identity>
npm run dev

# If bindings generation failed after deploy:
npx ctg generate doom_valt --network ${appNetwork.name}`}
      </pre>
    </section>
  );
}
