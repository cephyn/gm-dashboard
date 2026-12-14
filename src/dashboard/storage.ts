import { invoke } from "@tauri-apps/api/core";
import type { AppDocument } from "./types";

export type LoadResult =
  | { status: "ok"; document: AppDocument }
  | { status: "empty" }
  | { status: "error"; message: string };

export type StorageAdapter = {
  load(): Promise<LoadResult>;
  save(document: AppDocument): Promise<void>;
};

export const SAVE_DEBOUNCE_MS = 300;

export const tauriStorage: StorageAdapter = {
  async load() {
    return invoke<LoadResult>("load_app_data");
  },
  async save(document) {
    await invoke("save_app_data", { document });
  },
};
