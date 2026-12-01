import type { EngineId } from "./types.js";

/** Pinned target and minimum versions plus the probe configuration for an engine CLI (design §3.1). */
export interface EngineVersionPin {
  /** Target recommended version installed or tested */
  target: string;
  /** Minimum version verified for reliable turn execution */
  minimum: string;
  /** Command line arguments to probe version */
  probeArgs: readonly string[];
  /** Flag indicating whether ACP initialize handshake is supported */
  acpArgs?: readonly string[];
  /** Parser function extracting semver string from stdout/stderr */
  parseVersion: (stdout: string) => string | null;
}

/** "unchecked" is reserved for a probe that never ran; compareEngineVersion never returns it. */
export type VersionStatus = "tested" | "newer" | "older" | "unknown" | "unchecked";

export interface EngineVersionReport {
  version: string | null;
  status: VersionStatus;
  minimum: string;
  target: string;
  error?: string;
}

const firstSemver = (stdout: string): string | null => stdout.match(/([0-9]+\.[0-9]+\.[0-9]+)/)?.[1] ?? null;

export const ENGINE_VERSIONS: Readonly<Record<EngineId, EngineVersionPin>> = {
  claude: {
    target: "latest",
    minimum: "2.1.267",
    probeArgs: ["--version"],
    parseVersion: firstSemver,
  },
  opencode: {
    target: "2.2.5",
    minimum: "1.19.4",
    probeArgs: ["--version"],
    acpArgs: ["acp"],
    parseVersion: firstSemver,
  },
  codex: {
    target: "0.167.0",
    minimum: "0.146.0",
    probeArgs: ["--version"],
    parseVersion: firstSemver,
  },
  copilot: {
    target: "1.0.106",
    minimum: "1.0.103",
    probeArgs: ["--version"],
    acpArgs: ["--acp", "--stdio"],
    parseVersion: firstSemver,
  },
  antigravity: {
    target: "0.8.2",
    minimum: "0.7.0",
    probeArgs: ["--version"],
    parseVersion: firstSemver,
  },
  workbuddy: {
    target: "1.2.0",
    minimum: "1.0.0",
    probeArgs: ["--version"],
    parseVersion: firstSemver,
  },
  "openai-compat": {
    target: "v1",
    minimum: "v1",
    probeArgs: [],
    parseVersion: () => "v1",
  },
  "custom-acp": {
    target: "acp-1.0",
    minimum: "acp-1.0",
    probeArgs: ["--version"],
    acpArgs: ["--acp"],
    parseVersion: (stdout) => firstSemver(stdout) ?? "acp-1.0",
  },
};

type ParsedSemver = { core: [number, number, number]; prerelease: string[] };

// x.y.z with optional leading "v", prerelease identifiers, and ignored build metadata.
const SEMVER_RE = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z.-]+)?$/;

function parseSemver(value: string): ParsedSemver | null {
  const m = SEMVER_RE.exec(value.trim());
  if (!m) return null;
  return { core: [Number(m[1]), Number(m[2]), Number(m[3])], prerelease: m[4] ? m[4].split(".") : [] };
}

/** Semver precedence: numeric cores, then release > prerelease, then identifier rules (numeric < alphanumeric). */
function compareSemver(a: ParsedSemver, b: ParsedSemver): number {
  for (let i = 0; i < 3; i++) if (a.core[i] !== b.core[i]) return a.core[i] - b.core[i];
  if (a.prerelease.length === 0 || b.prerelease.length === 0) {
    if (a.prerelease.length === b.prerelease.length) return 0;
    return a.prerelease.length === 0 ? 1 : -1;
  }
  const len = Math.max(a.prerelease.length, b.prerelease.length);
  for (let i = 0; i < len; i++) {
    const x = a.prerelease[i];
    const y = b.prerelease[i];
    if (x === undefined) return -1; // shorter list with equal prefix sorts first
    if (y === undefined) return 1;
    if (x === y) continue;
    const xNum = /^\d+$/.test(x);
    const yNum = /^\d+$/.test(y);
    if (xNum && yNum) return Number(x) - Number(y);
    if (xNum !== yNum) return xNum ? -1 : 1;
    return x < y ? -1 : 1;
  }
  return 0;
}

/**
 * Where an installed version stands against a pin: "older" below minimum, "newer" above target,
 * "tested" within [minimum, target], "unknown" when the version is not parseable semver.
 * A symbolic pin ("latest", "v1", "acp-1.0") has no numeric bound: an exact match is tested,
 * and any parseable version passes a symbolic minimum.
 */
export function compareEngineVersion(version: string, pin: EngineVersionPin): "tested" | "newer" | "older" | "unknown" {
  const raw = version.trim();
  if (raw === pin.minimum || raw === pin.target) return "tested";
  const parsed = parseSemver(raw);
  if (!parsed) return "unknown";
  const min = parseSemver(pin.minimum);
  if (min && compareSemver(parsed, min) < 0) return "older";
  const target = parseSemver(pin.target);
  if (target && compareSemver(parsed, target) > 0) return "newer";
  return "tested";
}
