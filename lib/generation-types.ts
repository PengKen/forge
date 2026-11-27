export type AgentId = "product" | "architect" | "engineer" | "reviewer";

export type LaneInfo = {
  lane: number;
  model: string;
  style: string;
};

export const REVIEW_DIMENSIONS = ["visual", "interaction", "completeness", "robustness"] as const;

export type ReviewDimension = (typeof REVIEW_DIMENSIONS)[number];

export const DIMENSION_LABELS: Record<ReviewDimension, string> = {
  visual: "视觉",
  interaction: "交互",
  completeness: "完整度",
  robustness: "健壮性",
};

export type ReviewResult = {
  pass: boolean;
  score: number;
  issues: string[];
  summary: string;
  dimensions?: Partial<Record<ReviewDimension, number>>;
  highlights?: Partial<Record<ReviewDimension, string>>;
};

export const FUSED_STYLE = "融合";

export type FusionSource = {
  lane: number;
  style: string;
  html: string;
  review: ReviewResult;
};

export type FusionRequest = {
  baseLane: number;
  picks: Partial<Record<ReviewDimension, number>>;
  sources: FusionSource[];
};

export type FusionOutcome = {
  lane: number;
  score: number;
  baselineLane: number;
  baselineScore: number;
  improved: boolean;
};

export type GenerationEvent =
  | ({ type: "stage_start"; agent: AgentId } & Partial<LaneInfo>)
  | ({ type: "token"; agent: AgentId; text: string; reasoning?: boolean } & Partial<LaneInfo>)
  | ({ type: "stage_end"; agent: AgentId; output: string } & Partial<LaneInfo>)
  | ({ type: "review"; result: ReviewResult } & Partial<LaneInfo>)
  | ({ type: "html"; html: string } & Partial<LaneInfo>)
  | ({ type: "recommend"; lane: number } & Partial<LaneInfo>)
  | ({ type: "fusion" } & FusionOutcome)
  | ({
      type: "repair_exhausted";
      attempts: number;
      result: ReviewResult;
    } & Partial<LaneInfo>)
  | { type: "error"; message: string }
  | { type: "done" }
  | { type: "job"; id: string };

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
  fusion?: FusionRequest;
};

export type StepRecord = {
  id: string;
  agent: AgentId;
  lane?: number;
  model?: string;
  style?: string;
  status: "waiting" | "running" | "done" | "error" | "stopped";
  output: string;
  thinking?: string;
  review?: ReviewResult;
};

export type RaceLane = {
  lane: number;
  model: string;
  style: string;
  html: string;
  status: "waiting" | "running" | "done" | "stopped" | "error";
  score?: number;
  review?: ReviewResult;
};

export type WorkspaceProject = {
  id: string;
  title: string;
  messages: ChatMessage[];
  steps: StepRecord[];
  html: string;
  updatedAt: number;
  lanes?: RaceLane[];
  recommendedLane?: number;
  raceArchive?: {
    lanes: RaceLane[];
    recommendedLane?: number;
    chosenLane: number;
  };
  activeRun?: ActiveRun;
};

// Everything needed to reattach to a server-side generation job after a page reload.
export type ActiveRun = {
  jobId?: string;
  cursor: number;
  prompt: string;
  planning: boolean;
  race: 0 | 2 | 3;
  fusion: boolean;
  previousHtml: string;
  planParts: string[];
  repairWarnings: string[];
  fusionOutcome?: FusionOutcome;
  failed?: boolean;
};

export type WorkspaceVersion = {
  id: string;
  projectId: string;
  prompt: string;
  html: string;
  createdAt: number;
};
