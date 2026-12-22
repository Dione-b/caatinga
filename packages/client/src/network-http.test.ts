import { describe, expect, it } from "vitest";
import { resolveAllowHttp } from "./network-http.js";

describe("resolveAllowHttp", () => {
  it("uses an explicit allowHttp value", () => {
    expect(resolveAllowHttp({ rpcUrl: "https://rpc.example", allowHttp: true })).toBe(true);
    expect(resolveAllowHttp({ rpcUrl: "http://localhost:8000/rpc", allowHttp: false })).toBe(false);
  });

  it.each([
    "http://localhost:8000/rpc",
    "http://LOCALHOST:8000/rpc",
    "http://127.0.0.1:8000/rpc",
    "http://[::1]:8000/rpc",
  ])("defaults to true for loopback RPC %s", (rpcUrl) => {
    expect(resolveAllowHttp({ rpcUrl })).toBe(true);
  });

  it.each([
    "https://soroban-testnet.stellar.org",
    "http://192.168.1.20:8000/rpc",
    "http://rpc.example",
    "not a url",
  ])("defaults to false for non-loopback RPC %s", (rpcUrl) => {
    expect(resolveAllowHttp({ rpcUrl })).toBe(false);
  });
});
