import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { ENGINE_CAPABILITIES } from "../src/engines/capabilities.js";
import { ENGINE_VERSIONS } from "../src/engines/versions.js";

const ENGINE_IDS = [
  "claude",
  "codex",
  "copilot",
  "antigravity",
  "opencode",
  "workbuddy",
  "openai-compat",
  "custom-acp",
] as const;

type EngineId = (typeof ENGINE_IDS)[number];

// Design spec docs/design/step3-engine-registry-brief.md §3.2, verbatim.
const EXPECTED: Record<EngineId, Record<string, unknown>> = {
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

describe("ENGINE_CAPABILITIES", () => {
  it("covers exactly the eight engine types", () => {
    assert.deepEqual(Object.keys(ENGINE_CAPABILITIES).sort(), [...ENGINE_IDS].sort());
  });

  it("matches the design capability matrix for every engine", () => {
    for (const id of ENGINE_IDS) {
      assert.deepEqual(ENGINE_CAPABILITIES[id], EXPECTED[id], `capabilities for ${id}`);
    }
  });

  it("covers the same engines as the version pin matrix", () => {
    assert.deepEqual(Object.keys(ENGINE_CAPABILITIES).sort(), Object.keys(ENGINE_VERSIONS).sort());
  });
});
