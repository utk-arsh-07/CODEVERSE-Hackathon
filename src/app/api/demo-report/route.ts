/**
 * ============================================================================
 * GET /api/demo-report — Serve Pre-Generated Sample Evaluation Report
 * ============================================================================
 * Always available even when Supabase credentials are not configured.
 * ============================================================================
 */

import { NextResponse } from "next/server";
import { GetReportResponse } from "@/lib/contracts";
import { PRE_GENERATED_DEMO_REPORT } from "@/lib/demo-report";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse<GetReportResponse>> {
  return NextResponse.json(
    {
      ok: true,
      report: PRE_GENERATED_DEMO_REPORT,
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "public, max-age=60",
      },
    }
  );
}
