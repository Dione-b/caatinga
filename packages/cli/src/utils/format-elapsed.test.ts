import { describe, expect, it } from "vitest";
import { formatElapsed } from "./format-elapsed.js";

describe("formatElapsed", () => {
  it("shows tenths of a second under a minute", () => {
    expect(formatElapsed(0)).toBe("0.0s");
    expect(formatElapsed(840)).toBe("0.8s");
    expect(formatElapsed(12_345)).toBe("12.3s");
    expect(formatElapsed(59_940)).toBe("59.9s");
  });

  it("shows minutes and zero-padded seconds from a minute up", () => {
    expect(formatElapsed(60_000)).toBe("1m 00s");
    expect(formatElapsed(65_400)).toBe("1m 05s");
    expect(formatElapsed(754_000)).toBe("12m 34s");
  });

  it("treats a negative duration as zero", () => {
    expect(formatElapsed(-5)).toBe("0.0s");
  });
});
