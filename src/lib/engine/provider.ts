/**
 * ============================================================================
 * AgentBreakr — Person 3 Integration Bridge (`src/lib/engine/provider.ts`)
 * ============================================================================
 * The execution orchestrator imports `getEvaluationEngine()` from this module.
 * Wired to Person 3's production `agentEvaluationEngine` implementation.
 * ============================================================================
 */

import { AgentEvaluationEngineContract } from "../contracts";
import { agentEvaluationEngine } from "../evaluation";

let activeEngine: AgentEvaluationEngineContract = agentEvaluationEngine;

export function getEvaluationEngine(): AgentEvaluationEngineContract {
  return activeEngine;
}

/**
 * Allows integration tests to register a custom engine implementation at
 * startup without modifying the orchestrator.
 */
export function registerEvaluationEngine(
  engine: AgentEvaluationEngineContract
): void {
  activeEngine = engine;
}
