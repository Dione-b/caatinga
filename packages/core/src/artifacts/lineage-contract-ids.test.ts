import { describe, expect, it } from "vitest";
import type { ContractArtifact, ContractArtifactHistoryEntry } from "./artifact.schema.js";
import { listLineageContractIds } from "./lineage-contract-ids.js";

const ID_A = `C${"A".repeat(55)}`;
const ID_B = `C${"B".repeat(55)}`;
const ID_C = `C${"C".repeat(55)}`;

function historyEntry(contractId: string): ContractArtifactHistoryEntry {
  return {
    contractId,
    wasmHash: "a".repeat(64),
    deployedAt: "2026-01-01T00:00:00.000Z",
    supersededAt: "2026-01-02T00:00:00.000Z",
  };
}

function artifact(contractId: string, history?: ContractArtifactHistoryEntry[]): ContractArtifact {
  return {
    contractId,
    wasmHash: "b".repeat(64),
    deployedAt: "2026-01-03T00:00:00.000Z",
    sourcePath: "./contracts/oracle",
    wasmPath: "./target/oracle.wasm",
    dependencies: [],
    resolvedDeployArgs: {},
    ...(history ? { history } : {}),
  };
}

describe("listLineageContractIds", () => {
  it("should_return_only_the_current_id_when_there_is_no_history", () => {
    expect(listLineageContractIds(artifact(ID_A))).toEqual([ID_A]);
  });

  it("should_list_the_current_id_once_after_an_in_place_upgrade", () => {
    expect(listLineageContractIds(artifact(ID_A, [historyEntry(ID_A)]))).toEqual([ID_A]);
  });

  it("should_list_redeployed_ids_newest_first_without_duplicates", () => {
    const history = [
      historyEntry(ID_C),
      historyEntry(ID_B),
      historyEntry(ID_B),
      historyEntry(ID_A),
    ];
    expect(listLineageContractIds(artifact(ID_A, history))).toEqual([ID_A, ID_B, ID_C]);
  });
});
