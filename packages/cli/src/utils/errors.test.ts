import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { CaatingaError, CaatingaErrorCode } from "@caatinga/core";
import { printError } from "./errors.js";

// eslint-disable-next-line no-control-regex
const stripAnsi = (text: string) => text.replace(/\u001b\[[0-9;]*m/g, "");

describe("printError", () => {
  let errorSpy: MockInstance;

  beforeEach(() => {
    errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function printed(): string[] {
    return errorSpy.mock.calls.flatMap((call) => stripAnsi(String(call[0])).split("\n"));
  }

  it("should_print_the_message_code_and_hint_block", () => {
    printError(
      new CaatingaError(
        "Config not found.",
        CaatingaErrorCode.CONFIG_NOT_FOUND,
        "Run ctg init first."
      )
    );

    const lines = printed();
    expect(lines).toContain("  ✖ Error");
    expect(lines).toContain("  Config not found.");
    expect(lines).toContain(`  Code: ${CaatingaErrorCode.CONFIG_NOT_FOUND}`);
    expect(lines).toContain("  Hint: Run ctg init first.");
  });

  it("should_show_the_cause_on_its_own_line_under_the_failed_command", () => {
    printError(
      new CaatingaError(
        "Command failed: stellar contract deploy\nCause: error: client error (Connect)",
        CaatingaErrorCode.DEPLOY_FAILED
      )
    );

    const lines = printed();
    const commandLine = lines.indexOf("  Command failed: stellar contract deploy");
    expect(commandLine).toBeGreaterThan(-1);
    expect(lines[commandLine + 1]).toBe("  Cause: error: client error (Connect)");
  });

  it("should_align_every_line_of_a_multi_line_hint", () => {
    printError(
      new CaatingaError(
        "Invoke failed.",
        CaatingaErrorCode.INVOKE_FAILED,
        "Upgrade Stellar CLI:\n  stellar --version\n"
      )
    );

    const lines = printed();
    const hintLine = lines.indexOf("  Hint: Upgrade Stellar CLI:");
    expect(hintLine).toBeGreaterThan(-1);
    expect(lines[hintLine + 1]).toBe("          stellar --version");
  });

  it("should_omit_the_hint_when_there_is_none", () => {
    printError(new CaatingaError("Boom.", CaatingaErrorCode.UNEXPECTED_ERROR));

    expect(printed().some((line) => line.includes("Hint:"))).toBe(false);
  });
});
