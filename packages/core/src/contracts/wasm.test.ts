import { access, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CaatingaError, CaatingaErrorCode } from "../errors/CaatingaError.js";
import {
  buildStampPath,
  CURRENT_RUST_WASM_TARGET,
  findBuildFeaturesMismatch,
  hashWasm,
  LEGACY_RUST_WASM_TARGET,
  isMissingRustWasmTargetError,
  resolveWasmArtifactPath,
  toCurrentWasmTargetPath,
  writeBuildStamp,
} from "./wasm.js";

describe("build stamp", () => {
  let tmpDir: string;
  let wasmPath: string;

  beforeEach(async () => {
    tmpDir = await mkdtemp(path.join(os.tmpdir(), "caatinga-build-stamp-"));
    wasmPath = path.join(tmpDir, "counter.wasm");
    await writeFile(wasmPath, "wasm-bytes");
  });

  afterEach(async () => {
    await rm(tmpDir, { recursive: true, force: true });
  });

  it("should_not_fail_when_the_stamp_cannot_be_written", async () => {
    await mkdir(buildStampPath(wasmPath));

    await expect(writeBuildStamp({ wasmPath, buildFeatures: [] })).resolves.toBeUndefined();
  });

  it("should_not_fail_when_the_wasm_cannot_be_read", async () => {
    await rm(wasmPath);

    await expect(writeBuildStamp({ wasmPath, buildFeatures: [] })).resolves.toBeUndefined();
    await expect(access(buildStampPath(wasmPath))).rejects.toThrow();
  });

  it.each(["null", "1", "[]", "{}", "not json"])(
    "should_ignore_a_malformed_stamp (%s)",
    async (content) => {
      await writeFile(buildStampPath(wasmPath), content);

      await expect(
        findBuildFeaturesMismatch({
          wasmPath,
          wasmHash: await hashWasm(wasmPath),
          buildFeatures: [],
        })
      ).resolves.toBeUndefined();
    }
  );
});

describe("wasm target paths", () => {
  let tmpDir: string;

  afterEach(async () => {
    if (tmpDir) {
      await rm(tmpDir, { recursive: true, force: true });
    }
  });

  it("should_map_legacy_wasm32_unknown_unknown_paths_to_wasm32v1_none", () => {
    const legacy = `./contracts/counter/target/${LEGACY_RUST_WASM_TARGET}/release/counter.wasm`;

    expect(toCurrentWasmTargetPath(legacy)).toBe(
      `./contracts/counter/target/${CURRENT_RUST_WASM_TARGET}/release/counter.wasm`
    );
  });

  it("should_resolve_configured_wasm_path_when_file_exists", async () => {
    tmpDir = await mkdtemp(path.join(os.tmpdir(), "caatinga-wasm-"));
    const wasmPath = path.join(tmpDir, "counter.wasm");
    await writeFile(wasmPath, Buffer.from("wasm"), "utf8");

    await expect(resolveWasmArtifactPath(wasmPath)).resolves.toBe(wasmPath);
  });

  it("should_resolve_legacy_configured_path_when_only_wasm32v1_none_output_exists", async () => {
    tmpDir = await mkdtemp(path.join(os.tmpdir(), "caatinga-wasm-"));
    const legacyPath = path.join(
      tmpDir,
      "contracts",
      "counter",
      "target",
      LEGACY_RUST_WASM_TARGET,
      "release",
      "counter.wasm"
    );
    const currentPath = toCurrentWasmTargetPath(legacyPath);
    await mkdir(path.dirname(currentPath), { recursive: true });
    await writeFile(currentPath, Buffer.from("wasm"), "utf8");

    await expect(resolveWasmArtifactPath(legacyPath)).resolves.toBe(currentPath);
    await expect(access(legacyPath)).rejects.toBeDefined();
  });

  it("should_throw_CAATINGA_ARTIFACT_NOT_FOUND_when_neither_legacy_nor_current_path_exists", async () => {
    const previousCargoTargetDir = process.env.CARGO_TARGET_DIR;
    delete process.env.CARGO_TARGET_DIR;

    try {
      tmpDir = await mkdtemp(path.join(os.tmpdir(), "caatinga-wasm-"));
      const legacyPath = path.join(
        tmpDir,
        "contracts",
        "counter",
        "target",
        LEGACY_RUST_WASM_TARGET,
        "release",
        "counter.wasm"
      );

      await expect(resolveWasmArtifactPath(legacyPath)).rejects.toMatchObject({
        code: CaatingaErrorCode.ARTIFACT_NOT_FOUND,
      });
    } finally {
      if (previousCargoTargetDir === undefined) {
        delete process.env.CARGO_TARGET_DIR;
      } else {
        process.env.CARGO_TARGET_DIR = previousCargoTargetDir;
      }
    }
  });

  it("should_resolve_wasm_under_CARGO_TARGET_DIR_when_configured_path_missing", async () => {
    tmpDir = await mkdtemp(path.join(os.tmpdir(), "caatinga-wasm-"));
    const cargoTargetDir = path.join(tmpDir, "cargo-target");
    const configuredPath = path.join(
      tmpDir,
      "contracts",
      "counter",
      "target",
      CURRENT_RUST_WASM_TARGET,
      "release",
      "counter.wasm"
    );
    const actualWasmPath = path.join(
      cargoTargetDir,
      CURRENT_RUST_WASM_TARGET,
      "release",
      "counter.wasm"
    );

    await mkdir(path.dirname(actualWasmPath), { recursive: true });
    await writeFile(actualWasmPath, Buffer.from("wasm"), "utf8");

    const previous = process.env.CARGO_TARGET_DIR;
    process.env.CARGO_TARGET_DIR = cargoTargetDir;
    try {
      await expect(resolveWasmArtifactPath(configuredPath)).resolves.toBe(actualWasmPath);
    } finally {
      if (previous === undefined) {
        delete process.env.CARGO_TARGET_DIR;
      } else {
        process.env.CARGO_TARGET_DIR = previous;
      }
    }
  });

  it("should_include_CARGO_TARGET_DIR_hint_when_wasm_not_found_and_env_is_set", async () => {
    tmpDir = await mkdtemp(path.join(os.tmpdir(), "caatinga-wasm-"));
    const configuredPath = path.join(tmpDir, "missing", "counter.wasm");
    const cargoTargetDir = path.join(tmpDir, "cargo-target");

    const previous = process.env.CARGO_TARGET_DIR;
    process.env.CARGO_TARGET_DIR = cargoTargetDir;
    try {
      await expect(resolveWasmArtifactPath(configuredPath)).rejects.toMatchObject({
        code: CaatingaErrorCode.ARTIFACT_NOT_FOUND,
        hint: expect.stringContaining("CARGO_TARGET_DIR"),
      });
    } finally {
      if (previous === undefined) {
        delete process.env.CARGO_TARGET_DIR;
      } else {
        process.env.CARGO_TARGET_DIR = previous;
      }
    }
  });
});

describe("isMissingRustWasmTargetError", () => {
  const buildFailure = (options: { message?: string; hint?: string; cause?: unknown }) =>
    new CaatingaError(
      options.message ?? "cargo build failed",
      CaatingaErrorCode.BUILD_FAILED,
      options.hint,
      options.cause
    );

  it("should_return_false_when_error_is_not_a_CaatingaError", () => {
    expect(
      isMissingRustWasmTargetError(
        new Error(`the ${CURRENT_RUST_WASM_TARGET} target is not installed`)
      )
    ).toBe(false);
  });

  it("should_detect_missing_target_from_the_message", () => {
    expect(
      isMissingRustWasmTargetError(
        buildFailure({
          message: `error: the ${CURRENT_RUST_WASM_TARGET} target is not installed`,
        })
      )
    ).toBe(true);
  });

  it("should_detect_missing_target_from_the_hint", () => {
    expect(
      isMissingRustWasmTargetError(
        buildFailure({ hint: `run \`rustup target add ${CURRENT_RUST_WASM_TARGET}\`` })
      )
    ).toBe(true);
  });

  it("should_detect_missing_target_from_the_cause", () => {
    expect(
      isMissingRustWasmTargetError(
        buildFailure({
          cause: new Error(`target ${CURRENT_RUST_WASM_TARGET} needs to be installed`),
        })
      )
    ).toBe(true);
  });

  it("should_return_false_when_the_target_is_named_without_a_missing_target_phrase", () => {
    expect(
      isMissingRustWasmTargetError(
        buildFailure({ message: `compiling counter for ${CURRENT_RUST_WASM_TARGET} failed` })
      )
    ).toBe(false);
  });

  it("should_return_false_when_the_phrase_matches_but_the_target_is_not_named", () => {
    expect(isMissingRustWasmTargetError(buildFailure({ message: "linker `cc` not found" }))).toBe(
      false
    );
  });

  // Real `stellar contract build` output (Stellar CLI 30.0.1, rustc 1.100.0) for a
  // one-letter typo in the counter template. Stellar CLI echoes the cargo command,
  // so the target name is always present; "not found" comes from the compile error.
  it("should_return_false_for_an_ordinary_compile_error_with_the_target_installed", () => {
    const output = [
      `ℹ️  STELLAR_CLI_VERSION=30.0.1 cargo rustc --manifest-path=Cargo.toml --crate-type=cdylib --target=${CURRENT_RUST_WASM_TARGET} --release`,
      "error[E0425]: cannot find value `cont` in this scope",
      "  --> src/lib.rs:35:9",
      "   |",
      "35 |         cont",
      "   |         ^^^^ not found in this scope",
      "",
      "error: could not compile `counter` (lib) due to 1 previous error",
      "❌ error: exit status exit status: 101",
    ].join("\n");

    expect(
      isMissingRustWasmTargetError(
        buildFailure({ message: "Command failed: stellar contract build", hint: output })
      )
    ).toBe(false);
  });

  it("should_detect_the_rustc_missing_target_note_inside_multi_line_output", () => {
    const output = [
      `ℹ️  cargo rustc --manifest-path=Cargo.toml --crate-type=cdylib --target=${CURRENT_RUST_WASM_TARGET} --release`,
      "error[E0463]: can't find crate for `core`",
      "  |",
      `  = note: the \`${CURRENT_RUST_WASM_TARGET}\` target may not be installed`,
      `  = help: consider downloading the target with \`rustup target add ${CURRENT_RUST_WASM_TARGET}\``,
    ].join("\n");

    expect(
      isMissingRustWasmTargetError(
        buildFailure({ message: "Command failed: stellar contract build", hint: output })
      )
    ).toBe(true);
  });
});
