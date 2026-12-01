import type { EngineId } from "./types.js";

/** Static capability flags describing what an engine's driver can do (design §3.2). */
export interface EngineCapabilities {
  /** Supports resuming existing session ID without replaying full history */
  resume: boolean;
  /** Supports spawning isolated subagent child processes */
  subagents: boolean;
  /** Supports autonomous native self-review / approval loop */
  nativeReviewer: boolean;
  /** Supports live model discovery (CLI probe or remote API) */
  modelDiscovery: boolean;
  /** Max turn iterations for non-autonomous completion endpoints */
  stepCap?: number;
  /** Permitted approval modes */
  approvalModes: readonly ("ask" | "auto_edit" | "full")[];
}

// Named ENGINE_CAPABILITIES rather than the design's ENGINES so it can never collide with the
// vendored agent_wrap ENGINES export that external-engine-runner.ts already imports.
export const ENGINE_CAPABILITIES: Readonly<Record<EngineId, EngineCapabilities>> = {
  claude: {
    resume: true,
    subagents: false,
    nativeReviewer: true,
    modelDiscovery: false,
    approvalModes: ["ask", "auto_edit", "full"],
  },
  opencode: {
    resume: true,
    subagents: true,
    nativeReviewer: true,
    modelDiscovery: true,
    approvalModes: ["ask", "auto_edit", "full"],
  },
  codex: {
    resume: true,
    subagents: false,
    nativeReviewer: false,
    modelDiscovery: false,
    approvalModes: ["ask", "auto_edit"],
  },
  copilot: {
    resume: true,
    subagents: false,
    nativeReviewer: false,
    modelDiscovery: false,
    approvalModes: ["ask", "auto_edit"],
  },
  antigravity: {
    resume: true,
    subagents: true,
    nativeReviewer: true,
    modelDiscovery: true,
    approvalModes: ["ask", "auto_edit", "full"],
  },
  workbuddy: {
    resume: false,
    subagents: false,
    nativeReviewer: false,
    modelDiscovery: false,
    stepCap: 64,
    approvalModes: ["ask", "auto_edit"],
  },
  "openai-compat": {
    resume: false,
    subagents: false,
    nativeReviewer: false,
    modelDiscovery: true,
    stepCap: 64,
    approvalModes: ["ask", "full"],
  },
  "custom-acp": {
    resume: true,
    subagents: true,
    nativeReviewer: true,
    modelDiscovery: false,
    approvalModes: ["ask", "auto_edit", "full"],
  },
};
