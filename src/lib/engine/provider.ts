/**
 * ============================================================================
 * AgentBreakr — Person 3 Integration Bridge (`src/lib/engine/provider.ts`)
 * ============================================================================
 * The execution orchestrator imports `getEvaluationEngine()` from this module.
 *
 * INTEGRATION NOTE FOR PERSON 3:
 * Until Person 3's evaluation engine modules are merged, this provider exports
 * `stubEvaluationEngine` from `./stubs`. During integration, replace
 * `activeEngine` below with Person 3's production implementation of
 * `AgentEvaluationEngineContract` and remove `./stubs.ts`.
 * ============================================================================
 */

import { AgentEvaluationEngineContract } from "../contracts";
import { stubEvaluationEngine } from "./stubs";

let activeEngine: AgentEvaluationEngineContract = stubEvaluationEngine;

export function getEvaluationEngine(): AgentEvaluationEngineContract {
  return activeEngine;
}

/**
 * Allows Person 3's module or integration tests to register the custom engine
 * implementation at startup without modifying the orchestrator.
 */
export function registerEvaluationEngine(
  engine: AgentEvaluationEngineContract
): void {
  activeEngine = engine;
}
