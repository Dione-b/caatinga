import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { _resetEmittedWarnings, emitWarningToStderr } from "./emit-warning-to-stderr.js";

describe("emitWarningToStderr", () => {
  const spyOnStderr = () => vi.spyOn(process.stderr, "write").mockImplementation(() => true);

  beforeEach(() => {
    _resetEmittedWarnings();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    _resetEmittedWarnings();
  });

  it("writes the message and the indented remediation", () => {
    const stderrSpy = spyOnStderr();
    emitWarningToStderr({ message: "Stellar CLI 30.0.1 is untested.", remediation: "Pin 28.0.0." });

    expect(stderrSpy).toHaveBeenCalledTimes(1);
    expect(stderrSpy).toHaveBeenCalledWith(
      "Warning: Stellar CLI 30.0.1 is untested.\n  Pin 28.0.0.\n"
    );
  });

  it("writes the same warning once per process, however often it is emitted", () => {
    const stderrSpy = spyOnStderr();
    const warning = { message: "Stellar CLI 30.0.1 is untested.", remediation: "Pin 28.0.0." };

    for (let call = 0; call < 40; call += 1) {
      emitWarningToStderr(warning);
    }

    expect(stderrSpy).toHaveBeenCalledTimes(1);
  });

  it("still writes a warning with a different text", () => {
    const stderrSpy = spyOnStderr();
    emitWarningToStderr({ message: "Stellar CLI 30.0.1 is untested." });
    emitWarningToStderr({ message: "@stellar/stellar-sdk 17.5.0 is untested." });
    emitWarningToStderr({ message: "Stellar CLI 30.0.1 is untested.", remediation: "Pin 28.0.0." });

    expect(stderrSpy).toHaveBeenCalledTimes(3);
  });
});
