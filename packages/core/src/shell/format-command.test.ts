import { describe, expect, it } from "vitest";
import { formatCommandForDisplay, quoteShellArg } from "./format-command.js";

describe("quoteShellArg", () => {
  it("should_leave_shell_safe_arguments_unchanged", () => {
    for (const arg of [
      "stellar",
      "--network-passphrase",
      "https://soroban-testnet.stellar.org",
      "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
      "./target/wasm32v1-none/release/counter.wasm",
      "--",
      "key=value",
    ]) {
      expect(quoteShellArg(arg)).toBe(arg);
    }
  });

  it("should_quote_arguments_with_spaces_or_shell_metacharacters", () => {
    expect(quoteShellArg("Test SDF Network ; September 2015")).toBe(
      "'Test SDF Network ; September 2015'"
    );
    expect(quoteShellArg('{"amount":10}')).toBe(`'{"amount":10}'`);
    expect(quoteShellArg("$HOME")).toBe("'$HOME'");
    expect(quoteShellArg("a&b|c")).toBe("'a&b|c'");
  });

  it("should_escape_embedded_single_quotes", () => {
    expect(quoteShellArg("it's")).toBe(`'it'\\''s'`);
  });

  it("should_quote_the_empty_string", () => {
    expect(quoteShellArg("")).toBe("''");
  });
});

describe("formatCommandForDisplay", () => {
  it("should_render_a_stellar_invoke_that_can_be_pasted_into_a_shell", () => {
    expect(
      formatCommandForDisplay("stellar", [
        "contract",
        "invoke",
        "--id",
        "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
        "--rpc-url",
        "https://soroban-testnet.stellar.org",
        "--network-passphrase",
        "Test SDF Network ; September 2015",
        "--",
        "increment",
      ])
    ).toBe(
      "stellar contract invoke --id CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC --rpc-url https://soroban-testnet.stellar.org --network-passphrase 'Test SDF Network ; September 2015' -- increment"
    );
  });

  it("should_render_a_command_without_arguments", () => {
    expect(formatCommandForDisplay("cargo", [])).toBe("cargo");
  });
});
