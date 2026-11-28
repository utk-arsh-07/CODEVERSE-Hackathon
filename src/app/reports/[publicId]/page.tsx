"use client";

import { Suspense, useState, useEffect, use } from "react";
import Link from "next/link";
import { ReportView } from "@/components/report/report-view";
import type { EvalReport } from "@/lib/frontend-types";
import {
  AlertTriangle,
  Loader2,
  AlertCircle,
  ChevronLeft,
} from "lucide-react";

function ReportContent({
  params,
}: {
  params: Promise<{ publicId: string }>;
}) {
  const { publicId } = use(params);

  const [report, setReport] = useState<EvalReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchReport() {
      try {
        const res = await fetch(`/api/reports/${publicId}`);
        if (!res.ok) {
          throw new Error(
            res.status === 404 ? "Report not found" : `Error ${res.status}`
          );
        }
        const data = await res.json();
        setReport(data);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to load report"
        );
      } finally {
        setLoading(false);
      }
    }
    fetchReport();
  }, [publicId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center space-y-3">
          <Loader2 className="h-8 w-8 text-primary animate-spin mx-auto" />
          <p className="text-sm text-muted-foreground">Loading report...</p>
        </div>
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="min-h-screen bg-background">
        <nav className="border-b border-border bg-background/80 backdrop-blur-sm">
          <div className="max-w-6xl mx-auto px-6 h-14 flex items-center">
            <Link href="/" className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-primary" />
              <span className="font-bold text-lg tracking-tight">
                Agent<span className="text-primary">Breakr</span>
              </span>
            </Link>
          </div>
        </nav>
        <div className="max-w-lg mx-auto px-6 py-24 text-center">
          <AlertCircle className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
          <h1 className="text-xl font-bold text-foreground mb-2">
            Report Not Found
          </h1>
          <p className="text-muted-foreground text-sm mb-6">
            {error || "This report does not exist or has been removed."}
          </p>
          <Link
            href="/app"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:text-primary/80"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Back to Workbench
          </Link>
        </div>
      </div>
    );
  }

  return <ReportView report={report} />;
}

export default function ReportPage({
  params,
}: {
  params: Promise<{ publicId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background flex items-center justify-center">
          <Loader2 className="h-8 w-8 text-primary animate-spin" />
        </div>
      }
    >
      <ReportContent params={params} />
    </Suspense>
  );
}
