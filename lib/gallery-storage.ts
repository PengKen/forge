import { createId } from "./create-id";
import type { GalleryApp } from "./gallery-data";
import type { WorkspaceProject } from "./generation-types";

export const WORKSPACE_STORAGE_KEY = "forge-workspace-projects-v1";

const parseList = <T>(value: string | null): T[] => {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
};

export const createWorkspaceFromGallery = (app: GalleryApp) => {
  const project: WorkspaceProject = {
    id: createId(),
    title: `${app.title} · 副本`,
    messages: [
      {
        role: "assistant",
        content: "已从应用广场创建副本，可以继续描述你想修改的内容。",
      },
    ],
    steps: [],
    html: app.html,
    updatedAt: Date.now(),
  };
  const projects = parseList<WorkspaceProject>(
    localStorage.getItem(WORKSPACE_STORAGE_KEY),
  );
  localStorage.setItem(
    WORKSPACE_STORAGE_KEY,
    JSON.stringify([project, ...projects.filter((item) => item.id !== project.id)]),
  );
  return project;
};
