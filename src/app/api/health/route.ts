/**
 * ============================================================================
 * GET /api/health — Application Health & Capability Check
 * ============================================================================
 * Reports service status, available demo agents and test suites, execution
 * guardrail limits, and whether Supabase persistent report sharing is active.
 * ============================================================================
 */

import { NextResponse } from "next/server";
import {
  DEMO_AGENT_IDS,
  EXECUTION_LIMITS,
  HealthCheckResponse,
  SUITE_CATEGORIES,
} from "@/lib/contracts";
import { isSupabaseConfigured } from "@/lib/db/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse<HealthCheckResponse>> {
  const supabaseConfigured = isSupabaseConfigured();

  return NextResponse.json(
    {
      ok: true,
      service: "agentbreakr-api",
      status: "healthy",
      timestamp: new Date().toISOString(),
      version: "0.1.0",
      capabilities: {
        demoAgents: DEMO_AGENT_IDS,
        suites: SUITE_CATEGORIES,
        supabaseConfigured,
        persistentSharingAvailable: supabaseConfigured,
        limits: {
          defaultConcurrency: EXECUTION_LIMITS.DEFAULT_CONCURRENCY,
          maxConcurrency: EXECUTION_LIMITS.MAX_CONCURRENCY,
          defaultTimeoutMs: EXECUTION_LIMITS.DEFAULT_TIMEOUT_MS,
          maxTimeoutMs: EXECUTION_LIMITS.MAX_TIMEOUT_MS,
          maxTestsPerRun: EXECUTION_LIMITS.MAX_TESTS_PER_RUN,
        },
      },
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
