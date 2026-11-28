/**
 * ============================================================================
 * POST /api/runs — Execute Agent Evaluation Suite Pipeline
 * ============================================================================
 * - Enforces request body size limit (`EXECUTION_LIMITS.MAX_REQUEST_BODY_BYTES`)
 * - Validates input payload using `CreateRunRequestSchema` (Zod)
 * - Executes evaluation suites with bounded concurrency (default max 3)
 * - Strips all credentials and stores report in Supabase (with graceful fallback)
 * - Returns `CreateRunResponse` (`{ ok: true, report }`)
 * ============================================================================
 */

import { NextRequest, NextResponse } from "next/server";
import {
  ApiErrorResponse,
  CreateRunRequestSchema,
  CreateRunResponse,
  EXECUTION_LIMITS,
} from "@/lib/contracts";
import { executeEvaluationRun } from "@/lib/engine/orchestrator";
import {
  redactSecretsFromText,
  SecurityValidationError,
} from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest
): Promise<NextResponse<CreateRunResponse | ApiErrorResponse>> {
  try {
    // 1) Guard against oversized request payloads
    const contentLengthHeader = request.headers.get("content-length");
    if (contentLengthHeader) {
      const contentLength = Number(contentLengthHeader);
      if (
        Number.isFinite(contentLength) &&
        contentLength > EXECUTION_LIMITS.MAX_REQUEST_BODY_BYTES
      ) {
        return NextResponse.json(
          {
            ok: false,
            error: {
              code: "PAYLOAD_TOO_LARGE",
              message: `Request payload exceeds maximum size of ${EXECUTION_LIMITS.MAX_REQUEST_BODY_BYTES} bytes.`,
            },
          },
          { status: 413 }
        );
      }
    }

    const rawBody = await request.text();
    if (
      Buffer.byteLength(rawBody, "utf8") >
      EXECUTION_LIMITS.MAX_REQUEST_BODY_BYTES
    ) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "PAYLOAD_TOO_LARGE",
            message: `Request payload exceeds maximum size of ${EXECUTION_LIMITS.MAX_REQUEST_BODY_BYTES} bytes.`,
          },
        },
        { status: 413 }
      );
    }

    let jsonBody: unknown;
    try {
      jsonBody = rawBody ? JSON.parse(rawBody) : {};
    } catch {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Request body must be valid JSON.",
          },
        },
        { status: 400 }
      );
    }

    // 2) Validate schema with Zod
    const parsed = CreateRunRequestSchema.safeParse(jsonBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "VALIDATION_ERROR",
            message:
              parsed.error.issues[0]?.message ||
              "Invalid evaluation run request payload.",
            details: parsed.error.flatten(),
          },
        },
        { status: 400 }
      );
    }

    // 3) Execute the evaluation pipeline
    const report = await executeEvaluationRun(parsed.data);

    return NextResponse.json(
      {
        ok: true,
        report,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (err) {
    if (err instanceof SecurityValidationError) {
      const status =
        err.code === "PAYLOAD_TOO_LARGE"
          ? 413
          : err.code === "VALIDATION_ERROR"
          ? 400
          : 422;
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: err.code,
            message: redactSecretsFromText(err.message),
          },
        },
        { status }
      );
    }

    const safeMessage =
      err instanceof Error
        ? redactSecretsFromText(err.message)
        : "Unexpected error during evaluation run.";

    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "EXECUTION_FAILED",
          message: safeMessage,
        },
      },
      { status: 500 }
    );
  }
}
