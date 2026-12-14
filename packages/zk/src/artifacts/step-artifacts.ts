import { access } from "node:fs/promises";
import path from "node:path";
import { CaatingaError, CaatingaErrorCode } from "@caatinga/core";

/** A file one ZK step needs, and the command that produces it. */
export type StepInput = {
  path: string;
  producedBy: string;
};

/**
 * Checks that the files a ZK step reads exist before the step starts, so running
 * the steps out of order (`prove` before `build`, `invoke` before `prove`) reports
 * which command to run instead of an `ENOENT` or a snarkjs stack trace.
 */
export async function assertStepInputs(
  inputs: readonly StepInput[],
  cwd: string = process.cwd()
): Promise<void> {
  const missing: StepInput[] = [];
  for (const input of inputs) {
    try {
      await access(input.path);
    } catch {
      missing.push(input);
    }
  }

  if (missing.length === 0) {
    return;
  }

  const files = missing.map((input) => displayPath(input.path, cwd));
  const commands = [...new Set(missing.map((input) => `\`${input.producedBy}\``))];
  throw new CaatingaError(
    `Missing ZK artifact${files.length > 1 ? "s" : ""}: ${files.join(", ")}`,
    CaatingaErrorCode.ARTIFACT_NOT_FOUND,
    `Run ${commands.join(", then ")} first.`
  );
}

export type ProveInputsOptions = {
  circuitName: string;
  wasmPath: string;
  zkeyPath: string;
  verificationKeyPath: string;
  inputPath: string;
  cwd?: string;
};

/**
 * Inputs of `ctg zk prove`. The verification key is checked too: the prove manifest
 * hashes it, so without it a new proof would be written next to a stale `prove.json`.
 */
export async function assertProveInputs(options: ProveInputsOptions): Promise<void> {
  const cwd = options.cwd ?? process.cwd();
  try {
    await access(options.inputPath);
  } catch {
    const file = displayPath(options.inputPath, cwd);
    throw new CaatingaError(
      `Missing circuit input: ${file}`,
      CaatingaErrorCode.ARTIFACT_NOT_FOUND,
      `Write the circuit's input signals to ${file} as JSON, then run \`ctg zk prove ${options.circuitName}\`.`
    );
  }

  const build = `ctg zk build ${options.circuitName}`;
  await assertStepInputs(
    [
      { path: options.wasmPath, producedBy: build },
      { path: options.zkeyPath, producedBy: build },
      { path: options.verificationKeyPath, producedBy: build },
    ],
    cwd
  );
}

export type InvokeInputsOptions = {
  circuitName: string;
  proofPath: string;
  publicSignalsPath: string;
  verificationKeyPath: string;
  embedVk: boolean;
  cwd?: string;
};

/** Inputs of `ctg zk invoke`: the proof and public signals, and the key unless it is embedded. */
export async function assertInvokeInputs(options: InvokeInputsOptions): Promise<void> {
  const prove = `ctg zk prove ${options.circuitName}`;
  const inputs: StepInput[] = [
    { path: options.proofPath, producedBy: prove },
    { path: options.publicSignalsPath, producedBy: prove },
  ];
  if (!options.embedVk) {
    inputs.unshift({
      path: options.verificationKeyPath,
      producedBy: `ctg zk build ${options.circuitName}`,
    });
  }
  await assertStepInputs(inputs, options.cwd);
}

function displayPath(file: string, cwd: string): string {
  const relative = path.relative(cwd, path.resolve(cwd, file));
  return relative && !relative.startsWith("..") ? relative : file;
}
