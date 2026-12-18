import { describe, it, expect, vi, beforeEach, afterEach, type MockInstance } from "vitest";
import { logger } from "./logger.js";
import chalk from "chalk";

describe("logger", () => {
  let logSpy: MockInstance;
  let warnSpy: MockInstance;
  let errorSpy: MockInstance;

  beforeEach(() => {
    logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("should log info message with blue info icon", () => {
    logger.info("system ready");
    expect(logSpy).toHaveBeenCalledWith(`${chalk.blue("ℹ")} system ready`);
  });

  it("should log success message with green check icon and text", () => {
    logger.success("operation successful");
    expect(logSpy).toHaveBeenCalledWith(
      `${chalk.green("✔")} ${chalk.green("operation successful")}`
    );
  });

  it("should log warning message with yellow warning icon and text", () => {
    logger.warn("low balance");
    expect(warnSpy).toHaveBeenCalledWith(`${chalk.yellow("⚠")} ${chalk.yellow("low balance")}`);
  });

  it("should log error message with red error icon and text", () => {
    logger.error("connection lost");
    expect(errorSpy).toHaveBeenCalledWith(`${chalk.red("✖")} ${chalk.red("connection lost")}`);
  });

  it("should log muted message with gray arrow icon and text", () => {
    logger.muted("skipping check");
    expect(logSpy).toHaveBeenCalledWith(`${chalk.gray("›")} ${chalk.gray("skipping check")}`);
  });
  it("should log a passing check with a green check mark and no info icon", () => {
    logger.check("pass", "Node.js 22");
    expect(logSpy).toHaveBeenCalledWith(`${chalk.green("✓")} Node.js 22`);
  });

  it("should log a warning check with a yellow exclamation mark", () => {
    logger.check("warn", "Stellar CLI 30.0.1 (1 warning)");
    expect(logSpy).toHaveBeenCalledWith(`${chalk.yellow("!")} Stellar CLI 30.0.1 (1 warning)`);
  });

  it("should log a failing check in red on stdout", () => {
    logger.check("fail", "network testnet found");
    expect(logSpy).toHaveBeenCalledWith(`${chalk.red("✗")} ${chalk.red("network testnet found")}`);
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("should indent a nested check row, marker included", () => {
    logger.check("warn", "STELLAR_CLI_UNTESTED_VERSION: newer than 28.0.0", 2);
    expect(logSpy).toHaveBeenCalledWith(
      `  ${chalk.yellow("!")} STELLAR_CLI_UNTESTED_VERSION: newer than 28.0.0`
    );
  });
});
