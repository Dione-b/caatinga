import chalk from "chalk";

export const logger = {
  info(message: string) {
    if (!message) {
      console.log("");
      return;
    }
    console.log(`${chalk.blue("ℹ")} ${message}`);
  },
  success(message: string) {
    console.log(`${chalk.green("✔")} ${chalk.green(message)}`);
  },
  /** Like `success`, for commands whose stdout is machine-readable output. */
  successToStderr(message: string) {
    console.error(`${chalk.green("✔")} ${chalk.green(message)}`);
  },
  warn(message: string) {
    console.warn(`${chalk.yellow("⚠")} ${chalk.yellow(message)}`);
  },
  error(message: string) {
    console.error(`${chalk.red("✖")} ${chalk.red(message)}`);
  },
  muted(message: string) {
    console.log(`${chalk.gray("›")} ${chalk.gray(message)}`);
  },
  /**
   * One row of a checklist such as `ctg doctor`: a colored ✓ / ! / ✗ marker and
   * no `ℹ` prefix, so a failing or warning row stands out from passing ones.
   * `indent` nests a row, marker included, under the row above it.
   */
  check(status: CheckStatus, message: string, indent = 0) {
    const marker = CHECK_MARKERS[status];
    const text = status === "fail" ? chalk.red(message) : message;
    console.log(`${" ".repeat(indent)}${marker} ${text}`);
  },
};

export type CheckStatus = "pass" | "warn" | "fail";

const CHECK_MARKERS: Record<CheckStatus, string> = {
  pass: chalk.green("✓"),
  warn: chalk.yellow("!"),
  fail: chalk.red("✗"),
};
