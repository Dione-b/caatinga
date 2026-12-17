import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  CaatingaArtifactsSchema,
  CaatingaError,
  CaatingaErrorCode,
  createInitialArtifacts,
  type CaatingaConfig,
} from "@caatinga/core";
import { artifactsDiagnostic, configDiagnostic, networkDiagnostic } from "./project-diagnostic.js";

const loadConfigMock = vi.hoisted(() => vi.fn());
const readArtifactsMock = vi.hoisted(() => vi.fn());

vi.mock("@caatinga/core", async () => {
  const actual = await vi.importActual<typeof import("@caatinga/core")>("@caatinga/core");
  return {
    ...actual,
    loadConfig: loadConfigMock,
    readArtifacts: readArtifactsMock,
  };
});

const config: CaatingaConfig = {
  project: "app",
  defaultNetwork: "testnet",
  contracts: {
    app: { path: "contracts/app", wasm: "app.wasm", dependsOn: [], deployArgs: {} },
  },
  networks: {
    testnet: {
      rpcUrl: "https://soroban-testnet.stellar.org",
      networkPassphrase: "Test SDF Network ; September 2015",
    },
  },
};

const dependenciesError = new CaatingaError(
  "Project dependencies are not installed.",
  CaatingaErrorCode.DEPENDENCIES_NOT_INSTALLED,
  "Run npm install (or pnpm install) in the project root, then retry."
);

describe("configDiagnostic", () => {
  beforeEach(() => {
    loadConfigMock.mockReset();
  });

  it("does not duplicate the dependencies line when dependencies are missing", async () => {
    loadConfigMock.mockRejectedValue(dependenciesError);

    // dependenciesDiagnostic owns this line, so configDiagnostic must stay silent.
    await expect(configDiagnostic()).resolves.toBeUndefined();
  });

  it("passes when the config loads", async () => {
    loadConfigMock.mockResolvedValue(config);

    await expect(configDiagnostic()).resolves.toMatchObject({
      ok: true,
      label: "caatinga.config.ts found",
    });
  });
});

describe("artifactsDiagnostic", () => {
  const missingArtifactsError = new CaatingaError(
    "caatinga.artifacts.json was not found.",
    CaatingaErrorCode.ARTIFACT_NOT_FOUND
  );

  beforeEach(() => {
    loadConfigMock.mockReset();
    readArtifactsMock.mockReset();
  });

  it("leaves a readable manifest alone", async () => {
    readArtifactsMock.mockResolvedValue({});

    await expect(artifactsDiagnostic()).resolves.toEqual({
      ok: true,
      label: "caatinga.artifacts.json found",
    });
    expect(loadConfigMock).not.toHaveBeenCalled();
  });

  it("suggests restoring records or creating a valid manifest in place when missing", async () => {
    readArtifactsMock.mockRejectedValue(missingArtifactsError);
    loadConfigMock.mockResolvedValue({ ...config, project: 'app "test"' });

    const result = await artifactsDiagnostic();
    expect(result.ok).toBe(false);
    expect(result.fix).toContain("restore caatinga.artifacts.json from backup");
    expect(result.fix).not.toContain("ctg init");

    const json = result.fix?.match(
      /create caatinga\.artifacts\.json with (.+) in the current project/
    )?.[1];
    expect(CaatingaArtifactsSchema.parse(JSON.parse(json ?? ""))).toEqual(
      createInitialArtifacts('app "test"')
    );
  });

  it.each([
    "Fix the JSON shape before running Caatinga commands.",
    "Upgrade your @caatinga/cli package to the latest version to support this artifacts schema version.",
  ])("preserves the reader hint for an existing invalid manifest: %s", async (hint) => {
    readArtifactsMock.mockRejectedValue(
      new CaatingaError("Cannot use artifacts file", CaatingaErrorCode.ARTIFACT_INVALID, hint)
    );

    await expect(artifactsDiagnostic()).resolves.toEqual({
      ok: false,
      label: "caatinga.artifacts.json could not be read",
      fix: hint,
    });
    expect(loadConfigMock).not.toHaveBeenCalled();
  });

  it("suggests recovery instead of creation when the manifest cannot be read", async () => {
    readArtifactsMock.mockRejectedValue(
      Object.assign(new Error("Permission denied"), { code: "EACCES" })
    );

    await expect(artifactsDiagnostic()).resolves.toMatchObject({
      ok: false,
      fix: "Check the file's permissions or restore a valid caatinga.artifacts.json from backup.",
    });
    expect(loadConfigMock).not.toHaveBeenCalled();
  });

  it("offers init for new projects when both files are missing", async () => {
    readArtifactsMock.mockRejectedValue(missingArtifactsError);
    loadConfigMock.mockRejectedValue(
      new CaatingaError("Config is missing", CaatingaErrorCode.CONFIG_NOT_FOUND)
    );

    await expect(artifactsDiagnostic()).resolves.toMatchObject({
      ok: false,
      fix: expect.stringContaining("ctg init <project-name>"),
    });
  });

  it.each([
    new CaatingaError(
      "Config is invalid",
      CaatingaErrorCode.INVALID_CONFIG,
      "contracts: At least one contract must be configured."
    ),
    dependenciesError,
  ])("preserves the configuration hint when loading fails: $code", async (error) => {
    readArtifactsMock.mockRejectedValue(missingArtifactsError);
    loadConfigMock.mockRejectedValue(error);

    await expect(artifactsDiagnostic()).resolves.toMatchObject({
      ok: false,
      fix: error.hint,
    });
  });
});

describe("networkDiagnostic", () => {
  beforeEach(() => {
    loadConfigMock.mockReset();
  });

  it("skips the network check when dependencies are not installed", async () => {
    loadConfigMock.mockRejectedValue(dependenciesError);

    // Must not falsely report the network as missing before npm install.
    await expect(networkDiagnostic("testnet")).resolves.toBeUndefined();
  });

  it("still reports a genuinely missing network once the config loads", async () => {
    loadConfigMock.mockResolvedValue(config);

    await expect(networkDiagnostic("ghostnet")).resolves.toMatchObject({
      ok: false,
      label: "network ghostnet not found",
    });
  });

  it("reports a configured network as found", async () => {
    loadConfigMock.mockResolvedValue(config);

    await expect(networkDiagnostic("testnet")).resolves.toMatchObject({
      ok: true,
      label: "network testnet found",
    });
  });
});
