import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CaatingaError, CaatingaErrorCode } from "@caatinga/core";
import { assertInvokeInputs, assertProveInputs } from "./step-artifacts.js";
import { zkArtifactPaths, zkArtifactsDir } from "./zk-paths.js";
import { invokeVerifier } from "../invoke/invoke-verifier.js";

let cwd: string;

beforeEach(async () => {
  cwd = await mkdtemp(path.join(os.tmpdir(), "caatinga-zk-steps-"));
});

afterEach(async () => {
  await rm(cwd, { recursive: true, force: true });
});

const artifacts = () => zkArtifactPaths(path.join(cwd, zkArtifactsDir("main")));

async function touch(file: string): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, "{}");
}

async function captureError(run: () => Promise<void>): Promise<CaatingaError> {
  try {
    await run();
  } catch (error) {
    expect(error).toBeInstanceOf(CaatingaError);
    return error as CaatingaError;
  }
  throw new Error("expected the check to throw");
}

describe("assertInvokeInputs with everything in place", () => {
  it("passes when the proof, public signals and key exist", async () => {
    const paths = artifacts();
    await Promise.all([
      touch(paths.proof),
      touch(paths.publicSignals),
      touch(paths.verificationKey),
    ]);

    await expect(
      assertInvokeInputs({
        circuitName: "main",
        proofPath: paths.proof,
        publicSignalsPath: paths.publicSignals,
        verificationKeyPath: paths.verificationKey,
        embedVk: false,
        cwd,
      })
    ).resolves.toBeUndefined();
  });
});

describe("assertProveInputs", () => {
  it("asks for `ctg zk build` when prove runs before build", async () => {
    const inputPath = path.join(cwd, "circuits/main/input.json");
    await touch(inputPath);
    const paths = artifacts();

    const error = await captureError(() =>
      assertProveInputs({
        circuitName: "main",
        wasmPath: paths.wasm,
        zkeyPath: paths.zkey,
        verificationKeyPath: paths.verificationKey,
        inputPath,
        cwd,
      })
    );

    expect(error.code).toBe(CaatingaErrorCode.ARTIFACT_NOT_FOUND);
    expect(error.message).toContain(path.join(".artifacts/zk/main", "main_js", "main.wasm"));
    expect(error.message).toContain(".artifacts/zk/main/verification_key.json");
    expect(error.hint).toBe("Run `ctg zk build main` first.");
  });

  it("reports a missing verification key before any proof is written", async () => {
    const inputPath = path.join(cwd, "circuits/main/input.json");
    const paths = artifacts();
    await Promise.all([touch(inputPath), touch(paths.wasm), touch(paths.zkey)]);

    const error = await captureError(() =>
      assertProveInputs({
        circuitName: "main",
        wasmPath: paths.wasm,
        zkeyPath: paths.zkey,
        verificationKeyPath: paths.verificationKey,
        inputPath,
        cwd,
      })
    );

    expect(error.message).toBe("Missing ZK artifact: .artifacts/zk/main/verification_key.json");
  });

  it("points at input.json when the circuit has no inputs yet", async () => {
    const paths = artifacts();

    const error = await captureError(() =>
      assertProveInputs({
        circuitName: "main",
        wasmPath: paths.wasm,
        zkeyPath: paths.zkey,
        verificationKeyPath: paths.verificationKey,
        inputPath: path.join(cwd, "circuits/main/input.json"),
        cwd,
      })
    );

    expect(error.code).toBe(CaatingaErrorCode.ARTIFACT_NOT_FOUND);
    expect(error.message).toBe("Missing circuit input: circuits/main/input.json");
    expect(error.hint).toContain("ctg zk prove main");
  });
});

describe("assertInvokeInputs", () => {
  it("asks for `ctg zk prove` when invoke runs before prove", async () => {
    const paths = artifacts();
    await touch(paths.verificationKey);

    const error = await captureError(() =>
      assertInvokeInputs({
        circuitName: "main",
        proofPath: paths.proof,
        publicSignalsPath: paths.publicSignals,
        verificationKeyPath: paths.verificationKey,
        embedVk: false,
        cwd,
      })
    );

    expect(error.code).toBe(CaatingaErrorCode.ARTIFACT_NOT_FOUND);
    expect(error.message).toBe(
      "Missing ZK artifacts: .artifacts/zk/main/proof.json, .artifacts/zk/main/public.json"
    );
    expect(error.hint).toBe("Run `ctg zk prove main` first.");
  });

  it("lists build before prove when both steps are missing, and skips the key when it is embedded", async () => {
    const paths = artifacts();
    const options = {
      circuitName: "main",
      proofPath: paths.proof,
      publicSignalsPath: paths.publicSignals,
      verificationKeyPath: paths.verificationKey,
      cwd,
    };

    const separate = await captureError(() => assertInvokeInputs({ ...options, embedVk: false }));
    expect(separate.hint).toBe("Run `ctg zk build main`, then `ctg zk prove main` first.");

    const embedded = await captureError(() => assertInvokeInputs({ ...options, embedVk: true }));
    expect(embedded.message).not.toContain("verification_key.json");
    expect(embedded.hint).toBe("Run `ctg zk prove main` first.");
  });
});

describe("invokeVerifier", () => {
  it("names the missing step for the circuit whose artifacts directory it reads, before loading config", async () => {
    const paths = zkArtifactPaths(zkArtifactsDir("main"));

    const error = await captureError(async () => {
      await invokeVerifier({
        verifierContract: "verifier",
        network: "testnet",
        sourceAccount: "alice",
        proofPath: paths.proof,
        vkPath: paths.verificationKey,
        publicSignalsPath: paths.publicSignals,
        embedVk: true,
        cwd,
      });
    });

    expect(error.code).toBe(CaatingaErrorCode.ARTIFACT_NOT_FOUND);
    expect(error.message).toBe(
      "Missing ZK artifacts: .artifacts/zk/main/proof.json, .artifacts/zk/main/public.json"
    );
    expect(error.hint).toBe("Run `ctg zk prove main` first.");
  });

  it("names the given circuit when the proof lives outside its artifacts directory", async () => {
    const error = await captureError(async () => {
      await invokeVerifier({
        verifierContract: "verifier",
        network: "testnet",
        sourceAccount: "alice",
        proofPath: "proofs/proof.json",
        vkPath: "proofs/verification_key.json",
        publicSignalsPath: "proofs/public.json",
        embedVk: true,
        circuitName: "main",
        cwd,
      });
    });

    expect(error.code).toBe(CaatingaErrorCode.ARTIFACT_NOT_FOUND);
    expect(error.hint).toBe("Run `ctg zk prove main` first.");
  });
});
