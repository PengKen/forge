import { createId } from "./create-id";
import type { WorkspaceVersion } from "./generation-types";

const DB_NAME = "forge-workspace-versions";
const DB_VERSION = 1;
const STORE_NAME = "versions";
const MAX_VERSIONS_PER_PROJECT = 50;

const requestToPromise = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const openDatabase = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        const store = database.createObjectStore(STORE_NAME, { keyPath: "id" });
        store.createIndex("projectId", "projectId", { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

export async function listWorkspaceVersions(projectId: string) {
  const database = await openDatabase();
  try {
    const transaction = database.transaction(STORE_NAME, "readonly");
    const index = transaction.objectStore(STORE_NAME).index("projectId");
    const versions = await requestToPromise(
      index.getAll(IDBKeyRange.only(projectId)),
    );
    return (versions as WorkspaceVersion[]).sort(
      (a, b) => b.createdAt - a.createdAt,
    );
  } finally {
    database.close();
  }
}

export async function saveWorkspaceVersion(
  version: Omit<WorkspaceVersion, "id" | "createdAt">,
) {
  const database = await openDatabase();
  const record: WorkspaceVersion = {
    ...version,
    id: createId(),
    createdAt: Date.now(),
  };
  try {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    await requestToPromise(transaction.objectStore(STORE_NAME).put(record));
  } finally {
    database.close();
  }

  const versions = await listWorkspaceVersions(version.projectId);
  await Promise.all(
    versions
      .slice(MAX_VERSIONS_PER_PROJECT)
      .map((item) => deleteWorkspaceVersion(item.id)),
  );
  return record;
}

export async function deleteWorkspaceVersion(id: string) {
  const database = await openDatabase();
  try {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    await requestToPromise(transaction.objectStore(STORE_NAME).delete(id));
  } finally {
    database.close();
  }
}
