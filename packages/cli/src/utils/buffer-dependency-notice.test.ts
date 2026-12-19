import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { printBufferDependencyNotice } from "./buffer-dependency-notice.js";

describe("buffer dependency notice", () => {
  let tmpDir: string;
  let packageJsonPath: string;

  beforeEach(async () => {
    tmpDir = await mkdtemp(path.join(os.tmpdir(), "caatinga-buffer-notice-"));
    await mkdir(path.join(tmpDir, "apps", "web"), { recursive: true });
    packageJsonPath = path.join(tmpDir, "apps", "web", "package.json");
    await writeFile(packageJsonPath, "{}");
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await rm(tmpDir, { recursive: true, force: true });
  });

  function captureWarnings(): () => string {
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    return () => warnSpy.mock.calls.map((call) => String(call[0])).join("\n");
  }

  it.each([
    ["package-lock.json", "npm install --package-lock-only"],
    ["pnpm-lock.yaml", "pnpm install --lockfile-only"],
    ["bun.lock", "bun install --lockfile-only"],
    ["yarn.lock", "yarn install"],
  ])("should_map_%s_next_to_package_json_to_its_update_command", async (lockfile, command) => {
    await writeFile(path.join(tmpDir, "apps", "web", lockfile), "");
    const warnings = captureWarnings();

    await printBufferDependencyNotice([{ bufferDependency: { packageJsonPath, added: true } }]);

    expect(warnings()).toContain(`Run \`${command}\``);
  });

  it("should_find_the_workspace_lockfile_above_the_package", async () => {
    await writeFile(path.join(tmpDir, "pnpm-lock.yaml"), "");
    const warnings = captureWarnings();

    await printBufferDependencyNotice([{ bufferDependency: { packageJsonPath, added: true } }]);

    expect(warnings()).toContain("Run `pnpm install --lockfile-only`");
  });

  it("should_print_the_lockfile_command_when_buffer_was_added", async () => {
    await writeFile(path.join(tmpDir, "apps", "web", "package-lock.json"), "");
    const warnings = captureWarnings();

    await printBufferDependencyNotice([{}, { bufferDependency: { packageJsonPath, added: true } }]);

    expect(warnings()).toContain(`Set "buffer" to ^6 in ${packageJsonPath}`);
    expect(warnings()).toContain("npm install --package-lock-only");
    expect(warnings()).toContain("frozen install");
  });

  it("should_print_nothing_when_buffer_was_already_declared", async () => {
    const warnings = captureWarnings();

    await printBufferDependencyNotice([{ bufferDependency: { packageJsonPath, added: false } }]);

    expect(warnings()).toBe("");
  });
});
