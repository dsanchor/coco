import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ batch: vi.fn(), read: vi.fn(), query: vi.fn() }));
vi.mock("@azure/cosmos", () => ({
  CosmosClient: class {
    database() {
      return { container: () => ({ items: { batch: mocks.batch, query: mocks.query }, item: () => ({ read: mocks.read }) }) };
    }
  },
}));
vi.mock("@azure/identity", () => ({ DefaultAzureCredential: class {} }));
import { CosmosStore, household, type Doc } from "./store.js";

beforeEach(() => vi.clearAllMocks());
describe("adaptador Cosmos", () => {
  it("envía las modificaciones como un lote transaccional con control de concurrencia", async () => {
    mocks.batch.mockResolvedValue({ result: [{ statusCode: 200 }, { statusCode: 201 }] });
    const store = new CosmosStore("https://example.test", "fake-key");
    const doc: Doc = { id: "game:1", type: "game", householdId: household, _etag: "version-1", step: 1 };
    const attempt: Doc = { id: "attempt:1", type: "attempt", householdId: household };
    expect(await store.commit([{ kind: "replace", doc, etag: "version-1" }, { kind: "create", doc: attempt }])).toBe(true);
    const [operations, partition] = mocks.batch.mock.calls[0];
    expect(partition).toBe(household);
    expect(operations[0]).toMatchObject({ operationType: "Replace", ifMatch: "version-1" });
    expect(operations[0].resourceBody).not.toHaveProperty("_etag");
    expect(operations[1].operationType).toBe("Create");
  });
  it("comunica conflictos para que la operación pueda reintentarse", async () => {
    mocks.batch.mockRejectedValue({ code: 412 });
    const store = new CosmosStore("https://example.test", "fake-key");
    expect(await store.commit([{ kind: "create", doc: { id: "x", type: "game", householdId: household } }])).toBe(false);
  });
});
