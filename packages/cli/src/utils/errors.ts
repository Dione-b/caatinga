import chalk from "chalk";
import { toCaatingaError } from "@caatinga/core";

const SEPARATOR = chalk.gray("─".repeat(50));
const CAUSE_PREFIX = "Cause: ";
const HINT_LABEL = "  Hint: ";
const HINT_INDENT = " ".repeat(HINT_LABEL.length);

export function printError(error: unknown): void {
  const caatingaError = toCaatingaError(error);

  console.error("");
  console.error(SEPARATOR);
  console.error(chalk.red.bold("  ✖ Error"));
  console.error(SEPARATOR);
  for (const line of caatingaError.message.split("\n")) {
    console.error(formatMessageLine(line));
  }
  console.error("");
  console.error(chalk.gray(`  Code: ${caatingaError.code}`));

  if (caatingaError.hint) {
    console.error("");
    console.error(formatHint(caatingaError.hint));
  }

  console.error(SEPARATOR);
  console.error("");
}

// The underlying cause (see runCommand, #407) is what a reader needs first, so
// it gets its own label instead of blending into the command line above it.
function formatMessageLine(line: string): string {
  if (line.startsWith(CAUSE_PREFIX)) {
    return `  ${chalk.bold.white(CAUSE_PREFIX.trimEnd())} ${chalk.red(line.slice(CAUSE_PREFIX.length))}`;
  }
  return chalk.red(`  ${line}`);
}

// Hints are often multi-line (next steps, or captured tool output); keep every
// line aligned under the first one instead of only indenting the first.
function formatHint(hint: string): string {
  return hint
    .replace(/\s+$/, "")
    .split("\n")
    .map((line, index) => chalk.yellow(`${index === 0 ? HINT_LABEL : HINT_INDENT}${line}`))
    .join("\n");
}

export async function runCliAction(action: () => Promise<void>): Promise<void> {
  try {
    await action();
  } catch (error) {
    printError(error);
    process.exitCode = 1;
  }
}
