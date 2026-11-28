/**
 * ============================================================================
 * AgentBreakr — Supabase PostgreSQL Repository (`src/lib/db/repository.ts`)
 * ============================================================================
 * Handles server-only persistence of `EvaluationReport` records into the
 * `public.agent_reports` table using the Supabase service-role secret key.
 *
 * Graceful Degradation:
 * - If `SUPABASE_URL` or `SUPABASE_SERVICE_ROLE_KEY` are not configured, demo
 *   and evaluation runs still execute locally and are stored in a bounded
 *   server memory cache for the active session, while clearly flagging
 *   `persistence.persisted = false` and explaining that persistent public
 *   sharing requires Supabase configuration.
 * - The pre-generated sample report (`demo-sample-report`) is always available.
 * ============================================================================
 */

import crypto from "node:crypto";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { EvaluationReport, ReportPersistenceState } from "../contracts";
import {
  DEMO_SAMPLE_PUBLIC_ID,
  PRE_GENERATED_DEMO_REPORT,
} from "../demo-report";

interface AgentReportRow {
  id: string;
  public_id: string;
  created_at: string;
  report: EvaluationReport;
}

// Bounded in-memory fallback cache (max 100 recent reports in the current server process)
const MAX_MEMORY_REPORTS = 100;
const memoryReportStore = new Map<string, EvaluationReport>();

let cachedSupabaseClient: SupabaseClient | null = null;

/**
 * Generates an unpredictable, URL-safe public report identifier
 * (e.g. `ab_4f9kL2mP8qR1xW7vN3cT6yB5`).
 */
export function generatePublicReportId(): string {
  const randomPart = crypto.randomBytes(16).toString("base64url");
  return `ab_${randomPart}`;
}

/**
 * Checks whether server-side Supabase credentials are configured.
 * Note: We intentionally read ONLY server-side environment variables
 * (`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` / `SUPABASE_SECRET_KEY`)
 * and never expose secret keys via `NEXT_PUBLIC_*`.
 */
export function isSupabaseConfigured(): boolean {
  const url = process.env.SUPABASE_URL?.trim();
  const secretKey = (
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY
  )?.trim();
  return Boolean(url && secretKey);
}

function getSupabaseAdminClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) {
    return null;
  }

  if (cachedSupabaseClient) {
    return cachedSupabaseClient;
  }

  const url = process.env.SUPABASE_URL!.trim();
  const secretKey = (
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY
  )!.trim();

  cachedSupabaseClient = createClient(url, secretKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  return cachedSupabaseClient;
}

function saveToMemoryFallback(report: EvaluationReport): void {
  if (memoryReportStore.size >= MAX_MEMORY_REPORTS) {
    const oldestKey = memoryReportStore.keys().next().value;
    if (oldestKey) {
      memoryReportStore.delete(oldestKey);
    }
  }
  memoryReportStore.set(report.publicId, report);
}

/**
 * Saves a completed evaluation report to Supabase PostgreSQL (`agent_reports`).
 * Never throws on missing Supabase configuration or transient database errors;
 * instead returns an updated `EvaluationReport` with accurate `persistence` metadata.
 */
export async function saveEvaluationReport(
  report: EvaluationReport
): Promise<EvaluationReport> {
  const client = getSupabaseAdminClient();

  if (!client) {
    const fallbackState: ReportPersistenceState = {
      persisted: false,
      storageMode: "memory_fallback",
      sharePath: `/reports/${report.publicId}`,
      warning:
        "Supabase credentials (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY) are not configured. This report is cached in local process memory only; persistent public sharing across deployments is unavailable.",
    };
    const reportWithFallback: EvaluationReport = {
      ...report,
      persistence: fallbackState,
    };
    saveToMemoryFallback(reportWithFallback);
    return reportWithFallback;
  }

  const persistedState: ReportPersistenceState = {
    persisted: true,
    storageMode: "supabase",
    sharePath: `/reports/${report.publicId}`,
  };

  const candidateReport: EvaluationReport = {
    ...report,
    persistence: persistedState,
  };

  try {
    const { data, error } = await client
      .from("agent_reports")
      .insert({
        id: candidateReport.id,
        public_id: candidateReport.publicId,
        created_at: candidateReport.createdAt,
        report: candidateReport,
      })
      .select("id, public_id, created_at, report")
      .single<AgentReportRow>();

    if (error || !data) {
      const degradedState: ReportPersistenceState = {
        persisted: false,
        storageMode: "memory_fallback",
        sharePath: `/reports/${report.publicId}`,
        warning: `Report executed successfully, but Supabase persistence failed (${
          error?.message || "database insert error"
        }). Persistent sharing is temporarily unavailable.`,
      };
      const degradedReport: EvaluationReport = {
        ...report,
        persistence: degradedState,
      };
      saveToMemoryFallback(degradedReport);
      return degradedReport;
    }

    // Also keep in memory cache for instant reads
    saveToMemoryFallback(candidateReport);
    return candidateReport;
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Unexpected database connection failure";
    const degradedState: ReportPersistenceState = {
      persisted: false,
      storageMode: "memory_fallback",
      sharePath: `/reports/${report.publicId}`,
      warning: `Report executed successfully, but Supabase persistence encountered an error (${message}). Persistent sharing is unavailable.`,
    };
    const degradedReport: EvaluationReport = {
      ...report,
      persistence: degradedState,
    };
    saveToMemoryFallback(degradedReport);
    return degradedReport;
  }
}

/**
 * Retrieves an evaluation report by its public shareable ID.
 * Checks:
 *  1. Built-in pre-generated sample report (`demo-sample-report`)
 *  2. Local in-memory cache
 *  3. Supabase `public.agent_reports` table
 */
export async function getEvaluationReportByPublicId(
  publicId: string
): Promise<EvaluationReport | null> {
  if (publicId === DEMO_SAMPLE_PUBLIC_ID) {
    return PRE_GENERATED_DEMO_REPORT;
  }

  const cached = memoryReportStore.get(publicId);
  if (cached) {
    return cached;
  }

  const client = getSupabaseAdminClient();
  if (!client) {
    return null;
  }

  try {
    const { data, error } = await client
      .from("agent_reports")
      .select("id, public_id, created_at, report")
      .eq("public_id", publicId)
      .maybeSingle<AgentReportRow>();

    if (error || !data || !data.report) {
      return null;
    }

    const hydrated: EvaluationReport = {
      ...data.report,
      id: data.id || data.report.id,
      publicId: data.public_id || data.report.publicId,
      createdAt: data.created_at || data.report.createdAt,
      persistence: {
        persisted: true,
        storageMode: "supabase",
        sharePath: `/reports/${data.public_id}`,
      },
    };

    saveToMemoryFallback(hydrated);
    return hydrated;
  } catch {
    return null;
  }
}
