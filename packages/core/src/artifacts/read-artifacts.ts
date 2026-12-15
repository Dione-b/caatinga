import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { CaatingaError, CaatingaErrorCode } from "../errors/CaatingaError.js";
import {
  CaatingaArtifactsSchema,
  CURRENT_ARTIFACTS_SCHEMA_VERSION,
  type CaatingaArtifacts,
} from "./artifact.schema.js";

// Select the manifest version before validating its fields so Zod preserves their paths.
const ReadArtifactsSchema = z.discriminatedUnion("version", CaatingaArtifactsSchema.options);

const IDENTIFIER_RECOVERY_URL =
  "https://github.com/Dione-b/caatinga/blob/main/docs/recovery-scenarios.md#malformed-contract-identifiers";

function invalidArtifactsHint(error: SyntaxError | z.ZodError): string {
  const guidance = "Fix the JSON shape before running Caatinga commands.";
  if (!(error instanceof z.ZodError)) return guidance;

  const fields = new Set<string>();
  let hasInvalidIdentifier = false;
  for (const { path: issuePath } of error.issues) {
    if (issuePath.length === 0) continue;
    fields.add(z.core.toDotPath(issuePath));

    const field = issuePath.at(-1);
    const isContractField = issuePath[0] === "networks" && issuePath[2] === "contracts";
    const isIdentifierPath =
      issuePath.length === 5 ||
      (issuePath.length === 7 && issuePath[4] === "history" && typeof issuePath[5] === "number");
    if (isContractField && isIdentifierPath && (field === "contractId" || field === "wasmHash")) {
      hasInvalidIdentifier = true;
    }
  }

  const detail = fields.size ? ` Invalid fields: ${[...fields].join(", ")}.` : "";
  const recovery = hasInvalidIdentifier ? ` See ${IDENTIFIER_RECOVERY_URL}` : "";
  return `${guidance}${detail}${recovery}`;
}

export async function readArtifacts(cwd = process.cwd()): Promise<CaatingaArtifacts> {
  const artifactsPath = path.resolve(cwd, "caatinga.artifacts.json");

  try {
    const json = await readFile(artifactsPath, "utf8");
    const parsedJson = JSON.parse(json);

    if (parsedJson && typeof parsedJson === "object" && "version" in parsedJson) {
      const version = Number(parsedJson.version);
      if (version > CURRENT_ARTIFACTS_SCHEMA_VERSION) {
        throw new CaatingaError(
          `caatinga.artifacts.json version ${version} is not supported by this CLI version.`,
          CaatingaErrorCode.ARTIFACT_INVALID,
          "Upgrade your @caatinga/cli package to the latest version to support this artifacts schema version."
        );
      }
    }

    return ReadArtifactsSchema.parse(parsedJson);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      throw new CaatingaError(
        "caatinga.artifacts.json was not found.",
        CaatingaErrorCode.ARTIFACT_NOT_FOUND,
        "Restore caatinga.artifacts.json from backup, or run ctg doctor for instructions to create it in the current project before the first deployment."
      );
    }

    if (error instanceof SyntaxError || error instanceof z.ZodError) {
      throw new CaatingaError(
        "caatinga.artifacts.json is invalid.",
        CaatingaErrorCode.ARTIFACT_INVALID,
        invalidArtifactsHint(error)
      );
    }

    throw error;
  }
}
