import type { TurnEvent, ApprovalHandler } from "../types.js";
import type { LocalExecDaemon } from "@opensand/local-exec-daemon";
import type { HookDispatcher } from "../hooks.js";
import type { TranscriptManager } from "../transcript-manager.js";
import type { ModelDiscovery } from "./model-discovery.js";
import type { EngineCapabilities } from "./capabilities.js";
import type { EngineVersionPin, EngineVersionReport } from "./versions.js";
import type { EngineId, EngineDetectionResult, ExternalEngineConfig } from "./types.js";

export interface DriverTurnParams {
  sessionId: string;
  workspaceDir: string;
  userQuery: string;
  transcript: TranscriptManager;
  config: ExternalEngineConfig;
  daemon?: LocalExecDaemon;
  hookDispatcher?: HookDispatcher;
  onApprovalRequired?: ApprovalHandler;
  onEvent?: (event: TurnEvent) => void;
  systemPrompt?: string;
  sandboxProfile?: "read-only" | "workspace-write" | "full";
}

export interface DriverTurnResult {
  text: string;
  usage?: { inputTokens: number; outputTokens: number; costEstimateUsd?: number };
  sessionTainted?: boolean;
}

/** The contract every engine driver implements; concrete drivers land in Brief 3B. */
export interface EngineDriver {
  /** Unique engine identifier matching config.engine */
  readonly id: EngineId;
  /** Human-readable display name */
  readonly label: string;
  /** Primary vendor or protocol provider */
  readonly provider: string;
  /** Static capability flags */
  readonly capabilities: EngineCapabilities;
  /** Pinned version constraints and probe configuration */
  readonly versionPin: EngineVersionPin;

  /** Probe local environment for binary installation and version compatibility */
  detect(): Promise<EngineDetectionResult>;

  /** Perform active handshake to determine runtime version status */
  probeVersion(): Promise<EngineVersionReport>;

  /** Discover available models dynamically via CLI probe or remote endpoint */
  discoverModels(): Promise<ModelDiscovery>;

  /** Execute a single turn within the engine's execution context */
  runTurn(params: DriverTurnParams, signal?: AbortSignal): Promise<DriverTurnResult>;

  /** Abort any running process or child task associated with this session */
  abortSession(sessionId: string): Promise<void>;
}
