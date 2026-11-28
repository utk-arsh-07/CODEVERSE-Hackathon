"use client";

import { Suspense, useState, useEffect, useCallback, use } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Loader2,
  RefreshCw,
  Shield,
  Target,
  Zap,
  ArrowRight,
  AlertCircle,
  Clock,
  ChevronLeft,
} from "lucide-react";
import type { RunProgress, EvalCategory } from "@/lib/frontend-types";
import { getCategoryLabel } from "@/lib/utils";

const categoryIcons: Record<EvalCategory, React.ElementType> = {
  reliability: RefreshCw,
  robustness: Shield,
  accuracy: Target,
  performance: Zap,
};

function RunContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: runId } = use(params);

  const [progress, setProgress] = useState<RunProgress>({
    runId,
    status: "pending",
    completedTests: 0,
    totalTests: 0,
    errors: [],
  });
  const [pollError, setPollError] = useState<string | null>(null);

  const fetchProgress = useCallback(async () => {
    try {
      const res = await fetch(`/api/runs/${runId}`);
      if (!res.ok) throw new Error(`Status ${res.status}`);
      const data: RunProgress = await res.json();
      setProgress(data);
      setPollError(null);
      return data.status;
    } catch (err) {
      setPollError(
        err instanceof Error ? err.message : "Failed to fetch progress"
      );
      return "error";
    }
  }, [runId]);

  useEffect(() => {
    fetchProgress();
    const interval = setInterval(async () => {
      const status = await fetchProgress();
      if (status === "completed" || status === "failed") {
        clearInterval(interval);
      }
    }, 2000);
    return () => clearInterval(interval);
  }, [fetchProgress]);

  const pct =
    progress.totalTests > 0
      ? Math.round((progress.completedTests / progress.totalTests) * 100)
      : 0;
  const isComplete = progress.status === "completed";
  const isFailed = progress.status === "failed";
  const isRunning =
    progress.status === "running" || progress.status === "pending";

  return (
    <div className="min-h-screen bg-background">
      {/* Nav */}
      <nav className="sticky top-0 z-50 border-b border-border bg-background/80 backdrop-blur-sm">
        <div className="max-w-3xl mx-auto px-6 h-14 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-primary" />
            <span className="font-bold text-lg tracking-tight">
              Agent<span className="text-primary">Breakr</span>
            </span>
          </Link>
          <Link
            href="/app"
            className="text-sm text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Workbench
          </Link>
        </div>
      </nav>

      <main className="max-w-3xl mx-auto px-6 py-16">
        <div className="text-center mb-10">
          <h1 className="text-2xl font-bold text-foreground">
            {isComplete
              ? "Evaluation Complete"
              : isFailed
              ? "Evaluation Failed"
              : "Running Evaluation"}
          </h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Run ID:{" "}
            <code className="font-mono text-xs bg-muted px-1.5 py-0.5 rounded">
              {runId}
            </code>
          </p>
        </div>

        {/* Status card */}
        <div className="border border-border rounded-xl bg-card p-8 mb-6">
          {/* Icon */}
          <div className="flex justify-center mb-6">
            {isComplete && (
              <div className="w-16 h-16 rounded-full bg-emerald-50 flex items-center justify-center">
                <CheckCircle2 className="h-8 w-8 text-emerald-600" />
              </div>
            )}
            {isFailed && (
              <div className="w-16 h-16 rounded-full bg-red-50 flex items-center justify-center">
                <XCircle className="h-8 w-8 text-red-600" />
              </div>
            )}
            {isRunning && (
              <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center">
                <Loader2 className="h-8 w-8 text-primary animate-spin" />
              </div>
            )}
          </div>

          {/* Progress bar */}
          {progress.totalTests > 0 && (
            <div className="mb-6">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-muted-foreground">
                  {progress.completedTests} of {progress.totalTests} tests
                </span>
                <span className="text-sm font-medium text-foreground">
                  {pct}%
                </span>
              </div>
              <div className="h-2 bg-muted rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    isComplete
                      ? "bg-emerald-500"
                      : isFailed
                      ? "bg-red-500"
                      : "bg-primary"
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          )}

          {/* Current category */}
          {isRunning && progress.currentCategory && (
            <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
              {(() => {
                const Icon = categoryIcons[progress.currentCategory];
                return <Icon className="h-4 w-4" />;
              })()}
              <span>
                Running{" "}
                <span className="font-medium text-foreground">
                  {getCategoryLabel(progress.currentCategory)}
                </span>{" "}
                tests...
              </span>
            </div>
          )}

          {/* Indeterminate state */}
          {isRunning && progress.totalTests === 0 && (
            <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
              <Clock className="h-4 w-4 animate-pulse-subtle" />
              <span>Preparing evaluation...</span>
            </div>
          )}

          {/* Errors */}
          {progress.errors.length > 0 && (
            <div className="mt-6 space-y-2">
              {progress.errors.map((err, i) => (
                <div
                  key={i}
                  className="flex items-start gap-2 p-3 border border-red-200 bg-red-50 rounded-lg"
                >
                  <AlertCircle className="h-4 w-4 text-red-600 mt-0.5 shrink-0" />
                  <p className="text-xs text-red-700 font-mono">{err}</p>
                </div>
              ))}
            </div>
          )}

          {pollError && (
            <div className="mt-4 flex items-start gap-2 p-3 border border-amber-200 bg-amber-50 rounded-lg">
              <AlertCircle className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
              <p className="text-xs text-amber-700">
                Connection issue: {pollError}. Retrying...
              </p>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          {isComplete && progress.reportPublicId && (
            <Link
              href={`/reports/${progress.reportPublicId}`}
              className="inline-flex items-center gap-2 bg-primary text-primary-foreground font-semibold px-6 py-3 rounded-lg hover:bg-primary/90 transition-colors"
            >
              View Report
              <ArrowRight className="h-4 w-4" />
            </Link>
          )}
          {(isComplete || isFailed) && (
            <Link
              href="/app"
              className="inline-flex items-center gap-2 border border-border text-foreground font-medium px-6 py-3 rounded-lg hover:bg-accent transition-colors"
            >
              <RefreshCw className="h-4 w-4" />
              New Run
            </Link>
          )}
        </div>
      </main>
    </div>
  );
}

export default function RunPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background flex items-center justify-center">
          <Loader2 className="h-8 w-8 text-primary animate-spin" />
        </div>
      }
    >
      <RunContent params={params} />
    </Suspense>
  );
}
