import { executeAgent } from '../agents';
import type { AgentEvaluationEngineContract } from '../contracts';
import { evaluateTestCaseResponse } from './evaluators';
import { getTestCasesForSuites } from './suites';

export const agentEvaluationEngine: AgentEvaluationEngineContract = {
  getTestCasesForSuites,
  executeAgentTestCase: executeAgent,
  evaluateTestCaseResponse,
};
