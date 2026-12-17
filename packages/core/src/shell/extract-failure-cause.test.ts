import { describe, expect, it } from "vitest";
import { extractFailureCause } from "./extract-failure-cause.js";

describe("extractFailureCause", () => {
  it("should_return_undefined_for_missing_or_blank_output", () => {
    expect(extractFailureCause(undefined)).toBeUndefined();
    expect(extractFailureCause("")).toBeUndefined();
    expect(extractFailureCause("\n  \n\t")).toBeUndefined();
  });

  it("should_pick_the_stellar_cli_error_line_and_drop_the_leading_symbol", () => {
    // Real Stellar CLI 30 output for an unreachable RPC.
    expect(extractFailureCause("❌ error: client error (Connect)\n")).toBe(
      "error: client error (Connect)"
    );
  });

  it("should_prefer_the_last_error_line_over_trailing_context", () => {
    const output = [
      "ℹ️ Simulating transaction…",
      "❌ error: Networking or low-level protocol error: HTTP error: Request rejected `503`",
      "",
      "Caused by: the RPC server is unavailable",
    ].join("\n");

    expect(extractFailureCause(output)).toBe(
      "error: Networking or low-level protocol error: HTTP error: Request rejected `503`"
    );
  });

  it("should_recognize_cargo_error_codes", () => {
    const output = [
      "   Compiling counter v0.1.0",
      "error[E0425]: cannot find value `cnt` in this scope",
      "  --> src/lib.rs:12:9",
      "error: could not compile `counter` (lib) due to 1 previous error",
    ].join("\n");

    expect(extractFailureCause(output)).toBe(
      "error: could not compile `counter` (lib) due to 1 previous error"
    );
  });

  it("should_strip_ansi_colors", () => {
    expect(extractFailureCause("\u001b[31m\u001b[1merror\u001b[0m: account not found")).toBe(
      "error: account not found"
    );
  });

  it("should_fall_back_to_the_last_meaningful_line_and_skip_usage_footers", () => {
    const output = [
      "the contract does not exist on this network",
      "",
      "Usage: stellar contract invoke [OPTIONS] --id <CONTRACT_ID>",
      "For more information, try '--help'.",
    ].join("\n");

    expect(extractFailureCause(output)).toBe("the contract does not exist on this network");
  });

  it("should_truncate_very_long_lines", () => {
    const cause = extractFailureCause(`error: ${"x".repeat(500)}`);

    expect(cause).toHaveLength(200);
    expect(cause?.endsWith("…")).toBe(true);
  });
});
