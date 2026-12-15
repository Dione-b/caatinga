import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { CaatingaErrorCode } from "../errors/CaatingaError.js";
import { CaatingaArtifactsSchema } from "./artifact.schema.js";
import { readArtifacts } from "./read-artifacts.js";
import { createInitialArtifacts, writeArtifacts } from "./write-artifacts.js";

describe("writeArtifacts and readArtifacts", () => {
  let tmpDir: string;

  afterEach(async () => {
    if (tmpDir) {
      await rm(tmpDir, { recursive: true, force: true });
    }
  });

  it("should_roundtrip_valid_artifacts_json", async () => {
    tmpDir = await mkdtemp(path.join(os.tmpdir(), "caatinga-art-"));
    const initial = createInitialArtifacts("app");
    initial.networks.testnet = { contracts: {}, dependencyGraph: {} };

    await writeArtifacts(initial, tmpDir);
    const loaded = await readArtifacts(tmpDir);

    expect(loaded.project).toBe("app");
    expect(loaded.version).toBe(2);
    expect(loaded.networks.testnet?.contracts).toEqual({});

    const raw = await readFile(path.join(tmpDir, "caatinga.artifacts.json"), "utf8");
    expect(JSON.parse(raw).version).toBe(2);
  });

  it("should_create_initial_artifacts_with_network_scaffold", () => {
    const initial = createInitialArtifacts("app", { networks: ["testnet", "mainnet"] });

    expect(initial).toEqual({
      project: "app",
      version: 2,
      networks: {
        testnet: {
          contracts: {},
          dependencyGraph: {},
        },
        mainnet: {
          contracts: {},
          dependencyGraph: {},
        },
      },
    });
  });

  it("should_throw_CAATINGA_ARTIFACT_NOT_FOUND_when_file_missing", async () => {
    tmpDir = await mkdtemp(path.join(os.tmpdir(), "caatinga-art-"));
    await expect(readArtifacts(tmpDir)).rejects.toMatchObject({
      code: CaatingaErrorCode.ARTIFACT_NOT_FOUND,
    });
  });

  it("reports a missing manifest without evaluating project configuration", async () => {
    tmpDir = await mkdtemp(path.join(os.tmpdir(), "caatinga-art-"));
    const marker = path.join(tmpDir, "config-evaluated");
    await writeFile(
      path.join(tmpDir, "caatinga.config.ts"),
      `import { writeFileSync } from "node:fs"; writeFileSync(${JSON.stringify(marker)}, "evaluated");`,
      "utf8"
    );

    await expect(readArtifacts(tmpDir)).rejects.toMatchObject({
      code: CaatingaErrorCode.ARTIFACT_NOT_FOUND,
      hint: expect.stringContaining("run ctg doctor"),
    });
    await expect(readFile(marker, "utf8")).rejects.toMatchObject({ code: "ENOENT" });
  });

  it.each(["{", "null"])(
    "gives general guidance for an invalid JSON document: %s",
    async (json) => {
      tmpDir = await mkdtemp(path.join(os.tmpdir(), "caatinga-art-"));
      await writeFile(path.join(tmpDir, "caatinga.artifacts.json"), json, "utf8");

      await expect(readArtifacts(tmpDir)).rejects.toMatchObject({
        code: CaatingaErrorCode.ARTIFACT_INVALID,
        hint: "Fix the JSON shape before running Caatinga commands.",
      });
    }
  );

  it("names the version field when the manifest version is missing", async () => {
    tmpDir = await mkdtemp(path.join(os.tmpdir(), "caatinga-art-"));
    await writeFile(
      path.join(tmpDir, "caatinga.artifacts.json"),
      JSON.stringify({ project: "app", networks: {} }),
      "utf8"
    );

    await expect(readArtifacts(tmpDir)).rejects.toMatchObject({
      code: CaatingaErrorCode.ARTIFACT_INVALID,
      hint: "Fix the JSON shape before running Caatinga commands. Invalid fields: version.",
    });
  });

  describe("identifier recovery hints", () => {
    const recoveryUrl =
      "https://github.com/Dione-b/caatinga/blob/main/docs/recovery-scenarios.md#malformed-contract-identifiers";
    const contract = {
      contractId: "C".padEnd(56, "A"),
      wasmHash: "a".repeat(64),
      deployedAt: "2026-01-01T00:00:00.000Z",
      sourcePath: "contracts/vault",
      wasmPath: "target/vault.wasm",
    };

    async function writeContractManifest(
      version: number,
      contractEntry: Record<string, unknown>,
      contractName = "vault"
    ) {
      tmpDir = await mkdtemp(path.join(os.tmpdir(), "caatinga-art-"));
      await writeFile(
        path.join(tmpDir, "caatinga.artifacts.json"),
        JSON.stringify({
          project: "broken-app",
          version,
          networks: { testnet: { contracts: { [contractName]: contractEntry } } },
        }),
        "utf8"
      );
    }

    it.each([
      { version: 1, contractId: "not-a-contract" },
      { version: 2, contractId: null },
      { version: 2, contractId: undefined },
    ])(
      "names invalid identifier fields in a v$version manifest ($contractId)",
      async ({ version, contractId }) => {
        await writeContractManifest(version, { ...contract, contractId, wasmHash: "not-a-hash" });

        await expect(readArtifacts(tmpDir)).rejects.toMatchObject({
          code: CaatingaErrorCode.ARTIFACT_INVALID,
          hint:
            "Fix the JSON shape before running Caatinga commands. " +
            "Invalid fields: networks.testnet.contracts.vault.contractId, networks.testnet.contracts.vault.wasmHash. " +
            `See ${recoveryUrl}`,
        });
      }
    );

    it("points to the invalid identifier in a history entry", async () => {
      await writeContractManifest(
        2,
        {
          ...contract,
          history: [
            {
              contractId: contract.contractId,
              wasmHash: 123,
              deployedAt: contract.deployedAt,
              supersededAt: "2026-01-02T00:00:00.000Z",
            },
          ],
        },
        "vault.v1"
      );

      await expect(readArtifacts(tmpDir)).rejects.toMatchObject({
        code: CaatingaErrorCode.ARTIFACT_INVALID,
        hint:
          "Fix the JSON shape before running Caatinga commands. " +
          `Invalid fields: networks.testnet.contracts["vault.v1"].history[0].wasmHash. See ${recoveryUrl}`,
      });
    });

    it("omits the identifier runbook for an invalid deploy argument named contractId", async () => {
      await writeContractManifest(2, { ...contract, resolvedDeployArgs: { contractId: null } });

      await expect(readArtifacts(tmpDir)).rejects.toMatchObject({
        code: CaatingaErrorCode.ARTIFACT_INVALID,
        hint:
          "Fix the JSON shape before running Caatinga commands. " +
          "Invalid fields: networks.testnet.contracts.vault.resolvedDeployArgs.contractId.",
      });
    });
  });

  it("accepts dependency metadata in version 1 artifacts", () => {
    const artifacts = CaatingaArtifactsSchema.parse({
      project: "marketplace-app",
      version: 1,
      networks: {
        testnet: {
          contracts: {
            token: {
              contractId: "C".padEnd(56, "A"),
              wasmHash: "a".repeat(64),
              deployedAt: "2026-05-12T00:00:00.000Z",
              sourcePath: "./contracts/token",
              wasmPath: "./contracts/token.wasm",
              dependencies: [],
            },
            marketplace: {
              contractId: "C".padEnd(56, "B"),
              wasmHash: "b".repeat(64),
              deployedAt: "2026-05-12T00:00:00.000Z",
              sourcePath: "./contracts/marketplace",
              wasmPath: "./contracts/marketplace.wasm",
              dependencies: ["token"],
              resolvedDeployArgs: {
                tokenContractId: "C".padEnd(56, "A"),
              },
            },
          },
          dependencyGraph: {
            token: [],
            marketplace: ["token"],
          },
        },
      },
    });

    expect(artifacts.networks.testnet.dependencyGraph?.marketplace).toEqual(["token"]);
  });

  it("should_throw_CAATINGA_ARTIFACT_INVALID_when_version_is_unsupported", async () => {
    tmpDir = await mkdtemp(path.join(os.tmpdir(), "caatinga-art-"));
    const futureArtifacts = {
      project: "future-app",
      version: 99,
      networks: {},
    };
    await writeFile(
      path.join(tmpDir, "caatinga.artifacts.json"),
      JSON.stringify(futureArtifacts),
      "utf8"
    );
    await expect(readArtifacts(tmpDir)).rejects.toMatchObject({
      code: CaatingaErrorCode.ARTIFACT_INVALID,
      message: expect.stringContaining("version 99 is not supported"),
    });
  });
});
