import { Suspense } from "react";
import { WorkspaceClient } from "@/components/workspace/workspace-client";

export default function WorkspacePage() {
  return (
    <Suspense
      fallback={
        <div className="grid min-h-screen place-items-center bg-background text-sm text-muted">
          正在打开工作台…
        </div>
      }
    >
      <WorkspaceClient />
    </Suspense>
  );
}
