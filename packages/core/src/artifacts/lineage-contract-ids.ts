import type { ContractArtifact } from "./artifact.schema.js";

/**
 * Distinct contract IDs a contract has used, current first, then `history[]` newest to oldest.
 * An in-place upgrade keeps the contract ID, so its history entry repeats the current one;
 * each ID is listed once. Useful for querying events across redeploys.
 */
export function listLineageContractIds(artifact: ContractArtifact): string[] {
  const ids = [
    artifact.contractId,
    ...(artifact.history ?? []).map((entry) => entry.contractId).reverse(),
  ];
  return [...new Set(ids)];
}
