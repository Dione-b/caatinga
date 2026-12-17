import { beforeEach, describe, expect, it, vi } from "vitest";
import { execa } from "execa";
import { CaatingaErrorCode } from "../errors/CaatingaError.js";
import { runCommand } from "./run-command.js";

vi.mock("execa", () => ({ execa: vi.fn() }));

const execaMock = vi.mocked(execa);

describe("runCommand failureCode", () => {
  beforeEach(() => {
    execaMock.mockReset();
  });

  it("should_throw_with_provided_failureCode_when_execa_rejects", async () => {
    execaMock.mockRejectedValueOnce({ all: "boom", code: 1 });

    await expect(
      runCommand("false", [], {
        skipStellarVersionCheck: true,
        failureCode: CaatingaErrorCode.BUILD_FAILED,
      })
    ).rejects.toMatchObject({
      code: CaatingaErrorCode.BUILD_FAILED,
    });
  });

  it("should_default_to_COMMAND_FAILED_when_failureCode_is_absent", async () => {
    execaMock.mockRejectedValueOnce({ all: "boom", code: 1 });

    await expect(runCommand("false", [], { skipStellarVersionCheck: true })).rejects.toMatchObject({
      code: CaatingaErrorCode.COMMAND_FAILED,
    });
  });
});

describe("runCommand timeout", () => {
  beforeEach(() => {
    execaMock.mockReset();
  });

  it("should_pass_the_timeout_through_to_execa", async () => {
    execaMock.mockResolvedValueOnce({ stdout: "ok", stderr: "", all: "ok" } as never);

    await runCommand("node", ["-v"], { skipStellarVersionCheck: true, timeout: 1234 });

    expect(execaMock).toHaveBeenCalledWith(
      "node",
      ["-v"],
      expect.objectContaining({ timeout: 1234 })
    );
  });

  it("should_leave_the_timeout_undefined_when_not_requested", async () => {
    execaMock.mockResolvedValueOnce({ stdout: "ok", stderr: "", all: "ok" } as never);

    await runCommand("node", ["-v"], { skipStellarVersionCheck: true });

    expect(execaMock).toHaveBeenCalledWith(
      "node",
      ["-v"],
      expect.objectContaining({ timeout: undefined })
    );
  });

  it("should_surface_COMMAND_TIMEOUT_when_execa_reports_a_timed_out_run", async () => {
    execaMock.mockRejectedValueOnce({ timedOut: true, all: "" });

    await expect(
      runCommand("npm", ["view", "pkg"], { skipStellarVersionCheck: true, timeout: 60_000 })
    ).rejects.toMatchObject({
      code: CaatingaErrorCode.COMMAND_TIMEOUT,
      hint: expect.stringContaining("60s"),
    });
  });

  it("should_prefer_COMMAND_TIMEOUT_over_a_configured_failureCode", async () => {
    execaMock.mockRejectedValueOnce({ timedOut: true, all: "" });

    await expect(
      runCommand("stellar", ["contract", "deploy"], {
        skipStellarVersionCheck: true,
        failureCode: CaatingaErrorCode.DEPLOY_FAILED,
        timeout: 300_000,
      })
    ).rejects.toMatchObject({
      code: CaatingaErrorCode.COMMAND_TIMEOUT,
    });
  });
});

describe("runCommand failure cause (#407)", () => {
  beforeEach(() => {
    execaMock.mockReset();
  });

  it("should_put_the_underlying_cause_in_the_message_and_keep_the_full_output_in_the_hint", async () => {
    const output = "ℹ️ Simulating transaction…\n❌ error: client error (Connect)\n";
    execaMock.mockRejectedValueOnce({ all: output, exitCode: 1 });

    const error = await runCommand("stellar", ["contract", "deploy"], {
      skipStellarVersionCheck: true,
      failureCode: CaatingaErrorCode.DEPLOY_FAILED,
    }).catch((caught: unknown) => caught);

    expect(error).toMatchObject({
      code: CaatingaErrorCode.DEPLOY_FAILED,
      message: "Command failed: stellar contract deploy\nCause: error: client error (Connect)",
      hint: output,
    });
  });

  it("should_keep_the_previous_message_and_hint_when_there_is_no_output", async () => {
    execaMock.mockRejectedValueOnce({ all: "", exitCode: 1 });

    await expect(
      runCommand("stellar", ["contract", "invoke"], { skipStellarVersionCheck: true })
    ).rejects.toMatchObject({
      message: "Command failed: stellar contract invoke",
      hint: "Re-run the command with the underlying tool directly for full diagnostics.",
    });
  });
});

describe("runCommand failure message", () => {
  beforeEach(() => {
    execaMock.mockReset();
  });

  const args = [
    "contract",
    "invoke",
    "--network-passphrase",
    "Test SDF Network ; September 2015",
    "--",
    "increment",
  ];
  const pasteable =
    "stellar contract invoke --network-passphrase 'Test SDF Network ; September 2015' -- increment";

  it("should_print_a_failed_command_that_can_be_pasted_into_a_shell", async () => {
    execaMock.mockRejectedValueOnce({ all: "boom", exitCode: 1 });

    await expect(
      runCommand("stellar", args, { skipStellarVersionCheck: true })
    ).rejects.toMatchObject({
      message: `Command failed: ${pasteable}\nCause: boom`,
    });
  });

  it("should_quote_the_command_in_the_timeout_message_too", async () => {
    execaMock.mockRejectedValueOnce({ timedOut: true, all: "" });

    await expect(
      runCommand("stellar", args, { skipStellarVersionCheck: true, timeout: 1000 })
    ).rejects.toMatchObject({ message: `Command timed out: ${pasteable}` });
  });

  it("should_still_pass_the_raw_argument_array_to_the_subprocess", async () => {
    execaMock.mockResolvedValueOnce({ stdout: "ok", stderr: "", all: "ok" } as never);

    await runCommand("stellar", args, { skipStellarVersionCheck: true });

    expect(execaMock).toHaveBeenCalledWith("stellar", args, expect.anything());
  });
});
