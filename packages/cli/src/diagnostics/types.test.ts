import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import chalk from "chalk";
import { printDiagnostic } from "./types.js";

describe("printDiagnostic", () => {
  let logSpy: MockInstance;

  beforeEach(() => {
    logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const lines = () => logSpy.mock.calls.map(([line]) => String(line));

  it("should_print_a_passing_check_without_the_info_icon", () => {
    printDiagnostic({ ok: true, label: "Node.js 22.22.3" });

    expect(lines()).toEqual([`${chalk.green("✓")} Node.js 22.22.3`]);
  });

  it("should_mark_a_passing_check_with_warnings_as_a_warning", () => {
    printDiagnostic({
      ok: true,
      label: "Stellar CLI 30.0.1",
      warnings: [{ code: "STELLAR_CLI_UNTESTED_VERSION", message: "newer than 28.0.0" }],
    });

    expect(lines()).toEqual([
      `${chalk.yellow("!")} Stellar CLI 30.0.1 (1 warning)`,
      `${chalk.yellow("!")}   STELLAR_CLI_UNTESTED_VERSION: newer than 28.0.0`,
    ]);
  });

  it("should_print_a_failing_check_in_red", () => {
    printDiagnostic({ ok: false, label: "network testnet found", fix: "Add it to the config." });

    expect(lines()).toEqual([`${chalk.red("✗")} ${chalk.red("network testnet found")}`]);
  });
});
