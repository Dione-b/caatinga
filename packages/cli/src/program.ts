import chalk from "chalk";
import { Command, Help } from "commander";
import { registerBuildCommand } from "./commands/build.command.js";
import { registerDeployCommand } from "./commands/deploy.command.js";
import { registerUpgradeCommand } from "./commands/upgrade.command.js";
import { registerDevCommand } from "./commands/dev.command.js";
import { registerDoctorCommand } from "./commands/doctor.command.js";
import { registerGenerateCommand } from "./commands/generate.command.js";
import { registerInitCommand } from "./commands/init.command.js";
import { registerZkInitCommand } from "./commands/zk-init.command.js";
import { registerZkBuildCommand } from "./commands/zk-build.command.js";
import { registerZkImportCeremonyCommand } from "./commands/zk-import-ceremony.command.js";
import { registerZkVerifyCeremonyCommand } from "./commands/zk-verify-ceremony.command.js";
import { registerZkProveCommand } from "./commands/zk-prove.command.js";
import { registerZkInvokeCommand } from "./commands/zk-invoke.command.js";
import { registerInvokeCommand } from "./commands/invoke.command.js";
import { registerReadCommand } from "./commands/read.command.js";
import { registerStatusCommand } from "./commands/status.command.js";
import { registerMigrateCommand } from "./commands/migrate.command.js";
import { registerRollbackCommand } from "./commands/rollback.command.js";
import { registerEstimateCommand } from "./commands/estimate.command.js";
import { registerInspectCommand } from "./commands/inspect.command.js";
import { registerWireCommand } from "./commands/wire.command.js";
import { registerSyncEnvCommand } from "./commands/sync-env.command.js";
import { registerSmokeCommand } from "./commands/smoke.command.js";
import { registerRegressionCommand } from "./commands/regression.command.js";
import { registerCiCommand } from "./commands/ci.command.js";
import { registerIdentityCommand } from "./commands/identity.command.js";
import { registerVersionCommand } from "./commands/version.command.js";
import { resolveCliProgramName } from "./utils/cli-name.js";
import { CAATINGA_CLI_VERSION } from "./version.js";

export function createProgram(): Command {
  const program = new Command();

  program
    .name(resolveCliProgramName())
    .description("Developer toolkit for Stellar/Soroban dApps")
    .version(CAATINGA_CLI_VERSION, "-v, --version", "Output the current version")
    .configureHelp({
      formatHelp(cmd, helper) {
        if (cmd.parent !== null) {
          // `configureHelp` replaces `formatHelp` on the helper itself, so calling
          // `helper.formatHelp` here would re-enter this override and blow the stack.
          // Reach for Commander's built-in formatter instead.
          return Help.prototype.formatHelp.call(helper, cmd, helper);
        }

        const categories: Record<string, string[]> = {
          "Scaffolding & Setup": ["init", "identity"],
          "Build & Compilation": ["build"],
          "Deployment & Lifecycle": ["deploy", "upgrade", "rollback", "wire"],
          "Query & Execution": ["read", "invoke", "estimate", "dev"],
          "Status & Diagnostics": ["status", "inspect", "doctor", "sync-env", "migrate", "version"],
          "Zero-Knowledge (ZK) Proofs": ["zk"],
          "Automation & CI": ["smoke", "regression", "ci"],
        };

        const commandList = cmd.commands;
        const result: string[] = [];

        const name = cmd.name();

        result.push(chalk.bold(helper.commandDescription(cmd)));
        result.push("");
        result.push(`${chalk.bold("Usage:")} ${helper.commandUsage(cmd)}`);
        result.push("");
        result.push(chalk.bold("Commands (by domain):"));

        for (const [groupName, commandNames] of Object.entries(categories)) {
          const matchedCommands = commandList.filter((c) => commandNames.includes(c.name()));
          if (matchedCommands.length > 0) {
            result.push(`\n  ${chalk.yellow(`${groupName}:`)}`);
            for (const subCmd of matchedCommands) {
              const term = subCmd.name();
              const description = helper.commandDescription(subCmd);
              result.push(`    ${chalk.cyan(term.padEnd(20))} ${description}`);
            }
          }
        }

        const allConfiguredNames = Object.values(categories).flat();
        const otherCommands = commandList.filter((c) => !allConfiguredNames.includes(c.name()));
        if (otherCommands.length > 0) {
          result.push(`\n  ${chalk.yellow("Other Commands:")}`);
          for (const subCmd of otherCommands) {
            const term = subCmd.name();
            const description = helper.commandDescription(subCmd);
            result.push(`    ${chalk.cyan(term.padEnd(20))} ${description}`);
          }
        }

        result.push("");
        const optionTermLength = helper.longestOptionTermLength(cmd, helper);
        if (optionTermLength > 0) {
          result.push(chalk.bold("Options:"));
          const visibleOptions = helper.visibleOptions(cmd);
          for (const option of visibleOptions) {
            const term = helper.optionTerm(option);
            const description = helper.optionDescription(option);
            result.push(`  ${term.padEnd(optionTermLength + 2)} ${description}`);
          }
        }

        result.push("");
        result.push(chalk.bold("Quick start:"));
        for (const [step, command, what] of quickStartSteps(name)) {
          result.push(`  ${chalk.gray(step)} ${chalk.green(command.padEnd(56))} ${what}`);
        }
        result.push("");
        result.push(chalk.gray(`Run \`${name} <command> --help\` for a command's options.`));

        return result.join("\n");
      },
    });

  registerInitCommand(program);
  registerZkInitCommand(program);
  registerZkBuildCommand(program);
  registerZkImportCeremonyCommand(program);
  registerZkVerifyCeremonyCommand(program);
  registerZkProveCommand(program);
  registerZkInvokeCommand(program);
  registerDevCommand(program);
  registerDoctorCommand(program);
  registerBuildCommand(program);
  registerDeployCommand(program);
  registerUpgradeCommand(program);
  registerGenerateCommand(program);
  registerInvokeCommand(program);
  registerReadCommand(program);
  registerStatusCommand(program);
  registerMigrateCommand(program);
  registerRollbackCommand(program);
  registerEstimateCommand(program);
  registerInspectCommand(program);
  registerWireCommand(program);
  registerSyncEnvCommand(program);
  registerSmokeCommand(program);
  registerRegressionCommand(program);
  registerCiCommand(program);
  registerIdentityCommand(program);
  registerVersionCommand(program);

  return program;
}

/** The first commands a new user runs, in order, shown at the end of the top-level help. */
function quickStartSteps(name: string): Array<[string, string, string]> {
  return [
    ["1.", `${name} init my-dapp`, "create a project from a template"],
    ["2.", `${name} doctor`, "check Rust, Stellar CLI and your config"],
    ["3.", `${name} build`, "compile your contracts to WASM"],
    [
      "4.",
      `${name} deploy --network testnet --source <identity>`,
      "deploy and record contract IDs",
    ],
  ];
}
