"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ChevronLeft,
  Copy,
  Check,
  Download,
  RefreshCw,
  Shield,
  Target,
  Zap,
  CheckCircle2,
  XCircle,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Clock,
  Info,
  BarChart3,
  Minus,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import type {
  EvalReport,
  TestResult,
  EvalCategory,
  TestStatus,
} from "@/lib/frontend-types";
import {
  formatLatency,
  formatTokens,
  formatCost,
  getScoreColor,
  getStatusColor,
  getCategoryLabel,
} from "@/lib/utils";

/* ───── Score Ring ───── */
function ScoreRing({
  score,
  size = 120,
  label,
}: {
  score: number;
  size?: number;
  label?: string;
}) {
  const r = (size - 12) / 2;
  const circumference = 2 * Math.PI * r;
  const offset = circumference - (score / 100) * circumference;
  const color =
    score >= 80
      ? "#16a34a"
      : score >= 60
      ? "#f59e0b"
      : "#dc2626";

  return (
    <div className="flex flex-col items-center">
      <svg width={size} height={size} className="transform -rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="#f0efed"
          strokeWidth={8}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={8}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="score-ring"
          style={{ "--score-offset": offset } as React.CSSProperties}
        />
      </svg>
      <div
        className="absolute flex flex-col items-center justify-center"
        style={{ width: size, height: size }}
      >
        <span
          className="font-bold text-foreground"
          style={{ fontSize: size * 0.28 }}
        >
          {Math.round(score)}
        </span>
        {label && (
          <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">
            {label}
          </span>
        )}
      </div>
    </div>
  );
}

/* ───── Category Score Card ───── */
function CategoryCard({
  category,
  score,
  passed,
  failed,
  total,
  details,
}: {
  category: EvalCategory;
  score: number;
  passed: number;
  failed: number;
  total: number;
  details: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const icons: Record<EvalCategory, React.ElementType> = {
    reliability: RefreshCw,
    robustness: Shield,
    accuracy: Target,
    performance: Zap,
  };
  const colors: Record<EvalCategory, string> = {
    reliability: "text-blue-600 bg-blue-50",
    robustness: "text-amber-600 bg-amber-50",
    accuracy: "text-emerald-600 bg-emerald-50",
    performance: "text-purple-600 bg-purple-50",
  };
  const Icon = icons[category];
  const colorClass = colors[category];

  return (
    <div className="border border-border rounded-xl bg-card p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2.5">
          <div
            className={`w-8 h-8 rounded-lg flex items-center justify-center ${colorClass}`}
          >
            <Icon className="h-4 w-4" />
          </div>
          <span className="font-semibold text-foreground text-sm">
            {getCategoryLabel(category)}
          </span>
        </div>
        <span className={`text-2xl font-bold ${getScoreColor(score)}`}>
          {Math.round(score)}
        </span>
      </div>
      <div className="flex items-center gap-4 text-xs text-muted-foreground mb-2">
        <span className="flex items-center gap-1">
          <CheckCircle2 className="h-3 w-3 text-emerald-500" />
          {passed} passed
        </span>
        <span className="flex items-center gap-1">
          <XCircle className="h-3 w-3 text-red-500" />
          {failed} failed
        </span>
        <span>{total} total</span>
      </div>
      {/* Progress bar */}
      <div className="h-1.5 bg-muted rounded-full overflow-hidden mb-2">
        <div
          className="h-full bg-emerald-500 rounded-full"
          style={{ width: `${total > 0 ? (passed / total) * 100 : 0}%` }}
        />
      </div>
      <button
        onClick={() => setExpanded(!expanded)}
        className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors"
      >
        {expanded ? (
          <ChevronUp className="h-3 w-3" />
        ) : (
          <ChevronDown className="h-3 w-3" />
        )}
        {expanded ? "Hide" : "Show"} methodology
      </button>
      {expanded && (
        <p className="mt-2 text-xs text-muted-foreground leading-relaxed bg-muted/50 p-3 rounded-lg">
          {details}
        </p>
      )}
    </div>
  );
}

/* ───── Test Result Row ───── */
function TestResultRow({ result }: { result: TestResult }) {
  const [expanded, setExpanded] = useState(false);
  const statusIcons: Record<TestStatus, React.ElementType> = {
    pass: CheckCircle2,
    fail: XCircle,
    error: AlertCircle,
    skip: Minus,
  };
  const StatusIcon = statusIcons[result.status];

  return (
    <div className="border border-border rounded-lg overflow-hidden">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full text-left px-4 py-3 flex items-center gap-3 hover:bg-muted/30 transition-colors"
      >
        <StatusIcon
          className={`h-4 w-4 shrink-0 ${
            result.status === "pass"
              ? "text-emerald-600"
              : result.status === "fail"
              ? "text-red-600"
              : result.status === "error"
              ? "text-amber-600"
              : "text-zinc-400"
          }`}
        />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-foreground truncate">
              {result.name}
            </span>
            <span
              className={`text-[10px] font-medium px-1.5 py-0.5 rounded border ${getStatusColor(
                result.status
              )}`}
            >
              {result.status.toUpperCase()}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {result.latencyMs !== undefined && (
            <span className="text-xs text-muted-foreground font-mono">
              {formatLatency(result.latencyMs)}
            </span>
          )}
          <span className="text-[10px] text-muted-foreground font-mono bg-muted px-1.5 py-0.5 rounded">
            {result.evaluator}
          </span>
          {expanded ? (
            <ChevronUp className="h-3.5 w-3.5 text-muted-foreground" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
          )}
        </div>
      </button>
      {expanded && (
        <div className="px-4 pb-4 space-y-3 border-t border-border bg-muted/20">
          <div className="pt-3 grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
                Input
              </label>
              <pre className="mt-1 text-xs bg-sidebar text-sidebar-foreground p-3 rounded-lg overflow-x-auto whitespace-pre-wrap break-words max-h-40">
                {result.input || "(empty)"}
              </pre>
            </div>
            <div>
              <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
                Actual Output
              </label>
              <pre className="mt-1 text-xs bg-sidebar text-sidebar-foreground p-3 rounded-lg overflow-x-auto whitespace-pre-wrap break-words max-h-40">
                {result.actualOutput}
              </pre>
            </div>
          </div>
          <div>
            <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
              Expected Behaviour
            </label>
            <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
              {result.expectedBehaviour}
            </p>
          </div>
          <div
            className={`p-3 rounded-lg border text-xs leading-relaxed ${
              result.status === "pass"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : result.status === "fail"
                ? "bg-red-50 border-red-200 text-red-800"
                : "bg-amber-50 border-amber-200 text-amber-800"
            }`}
          >
            <span className="font-semibold">Explanation: </span>
            {result.explanation}
          </div>
          <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
            {result.latencyMs !== undefined && (
              <span className="flex items-center gap-1">
                <Clock className="h-3 w-3" />
                {formatLatency(result.latencyMs)}
              </span>
            )}
            {result.inputTokens !== undefined && (
              <span>Input tokens: {result.inputTokens}</span>
            )}
            {result.outputTokens !== undefined && (
              <span>Output tokens: {result.outputTokens}</span>
            )}
            {result.error && (
              <span className="text-red-600">Error: {result.error}</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ───── Report View ───── */
export function ReportView({
  report,
  isDemo = false,
}: {
  report: EvalReport;
  isDemo?: boolean;
}) {
  const [mounted, setMounted] = useState(false);
  const [copied, setCopied] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<EvalCategory | "all">(
    "all"
  );
  const [statusFilter, setStatusFilter] = useState<TestStatus | "all">("all");

  useEffect(() => {
    setMounted(true);
  }, []);

  const copyUrl = () => {
    const url = `${window.location.origin}/reports/${report.publicId}`;
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const downloadJson = () => {
    const blob = new Blob([JSON.stringify(report, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `agentbreakr-report-${report.publicId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredResults = report.results.filter((r) => {
    if (categoryFilter !== "all" && r.category !== categoryFilter) return false;
    if (statusFilter !== "all" && r.status !== statusFilter) return false;
    return true;
  });

  const passCount = report.results.filter((r) => r.status === "pass").length;
  const failCount = report.results.filter((r) => r.status === "fail").length;
  const errorCount = report.results.filter((r) => r.status === "error").length;

  // Chart data
  const pieData = [
    { name: "Passed", value: passCount, color: "#16a34a" },
    { name: "Failed", value: failCount, color: "#dc2626" },
    ...(errorCount > 0
      ? [{ name: "Errors", value: errorCount, color: "#f59e0b" }]
      : []),
  ];

  const latencyData = report.results
    .filter((r) => r.latencyMs !== undefined)
    .slice(0, 12)
    .map((r) => ({
      name: r.name.length > 20 ? r.name.substring(0, 20) + "…" : r.name,
      latency: r.latencyMs,
    }));

  // Agent label
  const agentLabel =
    report.agent.type === "demo"
      ? report.agent.agentId
          .split("-")
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(" ")
      : report.agent.type === "http"
      ? "HTTP Agent"
      : "OpenAI Agent";

  return (
    <div className="min-h-screen bg-background">
      {/* Nav */}
      <nav className="sticky top-0 z-50 border-b border-border bg-background/80 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-6 h-14 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-primary" />
            <span className="font-bold text-lg tracking-tight">
              Agent<span className="text-primary">Breakr</span>
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <button
              onClick={copyUrl}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground border border-border px-3 py-1.5 rounded-lg transition-colors"
            >
              {copied ? (
                <Check className="h-3 w-3 text-emerald-600" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
              {copied ? "Copied!" : "Copy URL"}
            </button>
            <button
              onClick={downloadJson}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground border border-border px-3 py-1.5 rounded-lg transition-colors"
            >
              <Download className="h-3 w-3" />
              JSON
            </button>
            <Link
              href="/app"
              className="inline-flex items-center gap-1.5 text-xs font-medium bg-primary text-primary-foreground px-3 py-1.5 rounded-lg hover:bg-primary/90 transition-colors"
            >
              <RefreshCw className="h-3 w-3" />
              New Run
            </Link>
          </div>
        </div>
      </nav>

      <main className="max-w-6xl mx-auto px-6 py-8">
        {/* Demo banner */}
        {isDemo && (
          <div className="mb-6 flex items-center gap-2 p-3 border border-amber-200 bg-amber-50 rounded-lg">
            <Info className="h-4 w-4 text-amber-600 shrink-0" />
            <p className="text-xs text-amber-700">
              <span className="font-semibold">Sample Report</span> — This is a
              pre-generated demo report. Run your own evaluation to see real
              results.
            </p>
            <Link
              href="/app"
              className="ml-auto text-xs font-semibold text-primary hover:text-primary/80 shrink-0"
            >
              Try it →
            </Link>
          </div>
        )}

        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-start gap-6 mb-8">
          <div className="flex-1">
            <h1 className="text-2xl font-bold text-foreground">
              Evaluation Report
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              {agentLabel} •{" "}
              {new Date(report.createdAt).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}{" "}
              • {report.results.length} tests
            </p>
          </div>
          <div className="relative flex items-center justify-center">
            <ScoreRing score={report.overallScore} size={110} label="overall" />
          </div>
        </div>

        {/* Category scores */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          {report.categoryScores.map((cs) => (
            <CategoryCard key={cs.category} {...cs} />
          ))}
        </div>

        {/* Charts row */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
          {/* Pass/Fail pie */}
          <div className="border border-border rounded-xl bg-card p-5">
            <h3 className="text-sm font-semibold text-foreground mb-4 flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-muted-foreground" />
              Test Results Distribution
            </h3>
            <div className="flex items-center justify-center">
              {mounted ? (
                <ResponsiveContainer width={180} height={180}>
                  <PieChart>
                    <Pie
                      data={pieData}
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={75}
                      dataKey="value"
                      strokeWidth={2}
                      stroke="#faf9f7"
                    >
                      {pieData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value) => [`${value}`, "Tests"]}
                      contentStyle={{
                        fontSize: "12px",
                        borderRadius: "8px",
                        border: "1px solid #e5e3df",
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="w-[180px] h-[180px]" />
              )}
              <div className="space-y-2 ml-4">
                {pieData.map((d) => (
                  <div key={d.name} className="flex items-center gap-2 text-xs">
                    <div
                      className="w-3 h-3 rounded-sm"
                      style={{ backgroundColor: d.color }}
                    />
                    <span className="text-muted-foreground">{d.name}</span>
                    <span className="font-semibold text-foreground">
                      {d.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Latency chart */}
          <div className="border border-border rounded-xl bg-card p-5">
            <h3 className="text-sm font-semibold text-foreground mb-4 flex items-center gap-2">
              <Clock className="h-4 w-4 text-muted-foreground" />
              Latency by Test (ms)
            </h3>
            {latencyData.length > 0 ? (
              mounted ? (
                <ResponsiveContainer width="100%" height={180}>
                  <BarChart data={latencyData}>
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 10 }}
                      angle={-20}
                      textAnchor="end"
                      height={50}
                    />
                    <YAxis tick={{ fontSize: 10 }} width={40} />
                    <Tooltip
                      formatter={(value) => [`${value}ms`, "Latency"]}
                      contentStyle={{
                        fontSize: "12px",
                        borderRadius: "8px",
                        border: "1px solid #e5e3df",
                      }}
                    />
                    <Bar dataKey="latency" fill="#e8623c" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-[180px]" />
              )
            ) : (
              <p className="text-xs text-muted-foreground italic text-center py-10">
                No latency data available
              </p>
            )}
          </div>
        </div>

        {/* Performance summary */}
        <div className="border border-border rounded-xl bg-card p-5 mb-8">
          <h3 className="text-sm font-semibold text-foreground mb-4 flex items-center gap-2">
            <Zap className="h-4 w-4 text-purple-600" />
            Performance Summary
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {[
              {
                label: "Avg Latency",
                value: formatLatency(report.performance.avgLatencyMs),
              },
              {
                label: "p50 Latency",
                value: formatLatency(report.performance.p50LatencyMs),
              },
              {
                label: "p95 Latency",
                value: formatLatency(report.performance.p95LatencyMs),
              },
              {
                label: "Input Tokens",
                value: formatTokens(report.performance.totalInputTokens),
              },
              {
                label: "Output Tokens",
                value: formatTokens(report.performance.totalOutputTokens),
              },
              {
                label: "Est. Cost",
                value: formatCost(report.performance.estimatedCostUsd),
              },
            ].map((stat) => (
              <div key={stat.label} className="text-center">
                <div className="text-lg font-bold text-foreground font-mono">
                  {stat.value}
                </div>
                <div className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider mt-0.5">
                  {stat.label}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-3 pt-3 border-t border-border">
            <p className="text-xs text-muted-foreground">
              Latency target:{" "}
              <span className="font-mono font-medium">
                {formatLatency(report.performance.latencyTarget)}
              </span>
              {report.performance.estimatedCostUsd === null && (
                <span className="ml-3 italic">
                  Cost estimation unavailable — demo agents do not incur API
                  costs.
                </span>
              )}
            </p>
          </div>
        </div>

        {/* Test results table */}
        <div className="mb-8">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-4">
            <h3 className="text-sm font-semibold text-foreground">
              All Test Results ({filteredResults.length})
            </h3>
            <div className="flex items-center gap-2 flex-wrap">
              <select
                value={categoryFilter}
                onChange={(e) =>
                  setCategoryFilter(e.target.value as EvalCategory | "all")
                }
                className="text-xs px-2.5 py-1.5 rounded-lg border border-input bg-background focus:outline-none focus:ring-2 focus:ring-ring/20"
              >
                <option value="all">All categories</option>
                <option value="reliability">Reliability</option>
                <option value="robustness">Robustness</option>
                <option value="accuracy">Accuracy</option>
                <option value="performance">Performance</option>
              </select>
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as TestStatus | "all")
                }
                className="text-xs px-2.5 py-1.5 rounded-lg border border-input bg-background focus:outline-none focus:ring-2 focus:ring-ring/20"
              >
                <option value="all">All statuses</option>
                <option value="pass">Passed</option>
                <option value="fail">Failed</option>
                <option value="error">Errors</option>
              </select>
            </div>
          </div>
          <div className="space-y-2">
            {filteredResults.length === 0 ? (
              <p className="text-sm text-muted-foreground italic text-center py-8">
                No tests match the current filters.
              </p>
            ) : (
              filteredResults.map((result) => (
                <TestResultRow key={result.id} result={result} />
              ))
            )}
          </div>
        </div>

        {/* Worst performing tests */}
        {failCount > 0 && (
          <div className="border border-red-200 rounded-xl bg-red-50/50 p-5 mb-8">
            <h3 className="text-sm font-semibold text-red-800 mb-3 flex items-center gap-2">
              <AlertCircle className="h-4 w-4" />
              Failed Tests — Requires Attention
            </h3>
            <div className="space-y-2">
              {report.results
                .filter((r) => r.status === "fail")
                .map((result) => (
                  <div
                    key={result.id}
                    className="bg-white border border-red-200 rounded-lg p-3"
                  >
                    <div className="flex items-start gap-2">
                      <XCircle className="h-4 w-4 text-red-600 mt-0.5 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-red-900">
                          {result.name}
                        </p>
                        <p className="text-xs text-red-700 mt-1">
                          {result.explanation}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-border py-6">
        <div className="max-w-6xl mx-auto px-6 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-3.5 w-3.5 text-primary" />
            <span className="text-xs font-semibold">
              Agent<span className="text-primary">Breakr</span>
            </span>
          </div>
          <span className="text-[10px] text-muted-foreground font-mono">
            Report {report.publicId}
          </span>
        </div>
      </footer>
    </div>
  );
}
