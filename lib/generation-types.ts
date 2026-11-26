export type AgentId = "product" | "architect" | "engineer" | "reviewer";

export type LaneInfo = {
  lane: number;
  model: string;
  style: string;
};

export type ReviewResult = {
  pass: boolean;
  score: number;
  issues: string[];
  summary: string;
};

export type GenerationEvent =
  | ({ type: "stage_start"; agent: AgentId } & Partial<LaneInfo>)
  | ({ type: "token"; agent: AgentId; text: string } & Partial<LaneInfo>)
  | ({ type: "stage_end"; agent: AgentId; output: string } & Partial<LaneInfo>)
  | ({ type: "review"; result: ReviewResult } & Partial<LaneInfo>)
  | ({ type: "html"; html: string } & Partial<LaneInfo>)
  | ({ type: "recommend"; lane: number } & Partial<LaneInfo>)
  | ({
      type: "repair_exhausted";
      attempts: number;
      result: ReviewResult;
    } & Partial<LaneInfo>)
  | { type: "error"; message: string }
  | { type: "done" };

export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

export type GenerateRequest = {
  prompt: string;
  mode?: "standard" | "fast" | "plan";
  race?: 0 | 2 | 3;
  currentHtml?: string;
  history?: ChatMessage[];
  approvedPlan?: string;
};

export type StepRecord = {
  id: string;
  agent: AgentId;
  lane?: number;
  model?: string;
  style?: string;
  status: "waiting" | "running" | "done" | "error" | "stopped";
  output: string;
  review?: ReviewResult;
};

export type WorkspaceProject = {
  id: string;
  title: string;
  messages: ChatMessage[];
  steps: StepRecord[];
  html: string;
  updatedAt: number;
};

export type WorkspaceVersion = {
  id: string;
  projectId: string;
  prompt: string;
  html: string;
  createdAt: number;
};
