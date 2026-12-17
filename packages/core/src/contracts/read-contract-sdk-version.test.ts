import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { CaatingaConfig } from "../config/config.schema.js";
import { readContractSorobanSdkVersions } from "./read-contract-sdk-version.js";

describe("readContractSorobanSdkVersions", () => {
  let tmpDir: string;

  afterEach(async () => {
    if (tmpDir) {
      await import("node:fs/promises").then((fs) =>
        fs.rm(tmpDir, { recursive: true, force: true })
      );
    }
  });

  it("should_read_soroban_sdk_version_from_contract_cargo_toml", async () => {
    tmpDir = await mkdtemp(path.join(os.tmpdir(), "caatinga-sdk-version-"));
    await mkdir(path.join(tmpDir, "contracts/counter"), { recursive: true });
    await writeFile(
      path.join(tmpDir, "contracts/counter/Cargo.toml"),
      `[dependencies]\nsoroban-sdk = "22.0.1"\n`
    );

    const config: CaatingaConfig = {
      project: "app",
      defaultNetwork: "testnet",
      contracts: {
        counter: {
          path: "./contracts/counter",
          wasm: "./rel/counter.wasm",
          dependsOn: [],
          deployArgs: {},
        },
      },
      networks: {
        testnet: {
          rpcUrl: "https://soroban-testnet.stellar.org",
          networkPassphrase: "Test SDF Network ; September 2015",
        },
      },
    };

    const versions = await readContractSorobanSdkVersions(config, tmpDir);
    expect(versions).toEqual([
      {
        contract: "counter",
        sorobanSdk: "22.0.1",
        cargoPath: "contracts/counter/Cargo.toml",
      },
    ]);
  });

  function counterConfig(): CaatingaConfig {
    return {
      project: "app",
      defaultNetwork: "testnet",
      contracts: {
        counter: {
          path: "./contracts/counter",
          wasm: "./rel/counter.wasm",
          dependsOn: [],
          deployArgs: {},
        },
      },
      networks: {
        testnet: {
          rpcUrl: "https://soroban-testnet.stellar.org",
          networkPassphrase: "Test SDF Network ; September 2015",
        },
      },
    };
  }

  async function writeWorkspace(rootCargoToml: string, crateCargoToml: string): Promise<void> {
    tmpDir = await mkdtemp(path.join(os.tmpdir(), "caatinga-sdk-version-"));
    await mkdir(path.join(tmpDir, "contracts/counter"), { recursive: true });
    await writeFile(path.join(tmpDir, "Cargo.toml"), rootCargoToml);
    await writeFile(path.join(tmpDir, "contracts/counter/Cargo.toml"), crateCargoToml);
  }

  it("should_read_soroban_sdk_inherited_from_workspace_dependencies", async () => {
    await writeWorkspace(
      `[workspace]\nresolver = "2"\nmembers = ["contracts/*"]\n\n[workspace.dependencies]\nsoroban-sdk = "27.0.6"\n`,
      `[package]\nname = "counter"\n\n[dependencies]\nsoroban-sdk = { workspace = true }\n\n[dev-dependencies]\nsoroban-sdk = { workspace = true, features = ["testutils"] }\n`
    );

    const versions = await readContractSorobanSdkVersions(counterConfig(), tmpDir);
    expect(versions).toEqual([
      {
        contract: "counter",
        sorobanSdk: "27.0.6",
        cargoPath: "contracts/counter/Cargo.toml",
      },
    ]);
  });

  it("should_read_workspace_soroban_sdk_from_an_inline_table_with_dotted_inheritance", async () => {
    await writeWorkspace(
      `[workspace]\nmembers = ["contracts/*"]\n\n[workspace.dependencies]\nsoroban-sdk = { version = "22.0.1", default-features = false }\n\n[profile.release]\nopt-level = "z"\n`,
      `[package]\nname = "counter"\n\n[dependencies]\nsoroban-sdk.workspace = true\n`
    );

    const versions = await readContractSorobanSdkVersions(counterConfig(), tmpDir);
    expect(versions[0]?.sorobanSdk).toBe("22.0.1");
  });

  it("should_read_workspace_soroban_sdk_declared_as_its_own_table", async () => {
    await writeWorkspace(
      `[workspace]\nmembers = ["contracts/*"]\n\n[workspace.dependencies.soroban-sdk]\nversion = "23.1.0"\nfeatures = ["alloc"]\n`,
      `[package]\nname = "counter"\n\n[dependencies]\nsoroban-sdk = { workspace = true }\n`
    );

    const versions = await readContractSorobanSdkVersions(counterConfig(), tmpDir);
    expect(versions[0]?.sorobanSdk).toBe("23.1.0");
  });

  it.each([
    ["a commented header", `[workspace] # root\n\n[workspace.dependencies] # shared\n`],
    ["only subtables", `[workspace.dependencies]\n`],
  ])("should_find_the_workspace_declared_with_%s", async (_label, header) => {
    await writeWorkspace(
      `${header}soroban-sdk = "27.0.6"\n`,
      `[package]\nname = "counter"\n\n[dependencies]\nsoroban-sdk = { workspace = true }\n`
    );

    const versions = await readContractSorobanSdkVersions(counterConfig(), tmpDir);
    expect(versions[0]?.sorobanSdk).toBe("27.0.6");
  });

  it.each([
    ["its own version", `version = "26.0.0"`, "26.0.0"],
    ["the workspace version", `workspace = true`, "27.0.6"],
  ])("should_read_a_dependency_table_with_%s", async (_label, entry, expected) => {
    await writeWorkspace(
      `[workspace]\n\n[workspace.dependencies]\nsoroban-sdk = "27.0.6"\n`,
      `[package]\nname = "counter"\n\n[dependencies.soroban-sdk]\n${entry}\n`
    );

    const versions = await readContractSorobanSdkVersions(counterConfig(), tmpDir);
    expect(versions[0]?.sorobanSdk).toBe(expected);
  });

  it("should_leave_version_undefined_when_the_workspace_does_not_declare_soroban_sdk", async () => {
    await writeWorkspace(
      `[workspace]\nmembers = ["contracts/*"]\n\n[workspace.dependencies]\nserde = "1"\n`,
      `[package]\nname = "counter"\n\n[dependencies]\nsoroban-sdk = { workspace = true }\n`
    );

    const versions = await readContractSorobanSdkVersions(counterConfig(), tmpDir);
    expect(versions[0]?.sorobanSdk).toBeUndefined();
  });
});
