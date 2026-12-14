import type { StorageAdapter, LoadResult } from "../dashboard/storage";
import type { AppDocument } from "../dashboard/types";

export type MemoryStorage = StorageAdapter & {
  saves: AppDocument[];
};

export function createMemoryStorage(initial?: AppDocument | LoadResult): MemoryStorage {
  const result: LoadResult =
    initial === undefined
      ? { status: "empty" }
      : "status" in initial
        ? initial
        : { status: "ok", document: initial };
  const saves: AppDocument[] = [];

  return {
    saves,
    async load() {
      return result;
    },
    async save(document) {
      saves.push(document);
    },
  };
}
