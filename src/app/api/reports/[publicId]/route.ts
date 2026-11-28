/**
 * ============================================================================
 * GET /api/reports/[publicId] — Retrieve a Stored Public Report
 * ============================================================================
 * Validates `publicId` with Zod and looks up the sanitized report from Supabase
 * (or the in-memory session cache / pre-generated sample report fallback).
 * ============================================================================
 */

import { NextRequest, NextResponse } from "next/server";
import {
  ApiErrorResponse,
  GetReportResponse,
  PublicIdParamSchema,
} from "@/lib/contracts";
import { getEvaluationReportByPublicId } from "@/lib/db/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ publicId: string }> }
): Promise<NextResponse<GetReportResponse | ApiErrorResponse>> {
  try {
    const resolvedParams = await context.params;
    const parsedId = PublicIdParamSchema.safeParse(resolvedParams?.publicId);

    if (!parsedId.success) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "VALIDATION_ERROR",
            message:
              parsedId.error.issues[0]?.message || "Invalid report identifier.",
          },
        },
        { status: 400 }
      );
    }

    const report = await getEvaluationReportByPublicId(parsedId.data);

    if (!report) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "REPORT_NOT_FOUND",
            message: `No evaluation report found for public ID "${parsedId.data}".`,
          },
        },
        { status: 404 }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        report,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "private, max-age=10",
        },
      }
    );
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INTERNAL_ERROR",
          message: "Failed to retrieve evaluation report.",
        },
      },
      { status: 500 }
    );
  }
}
