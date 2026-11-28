"use client";

import { Suspense, useState, useCallback, useEffect, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  ShieldCheck,
  ShieldAlert,
  Braces,
  Globe,
  Settings2,
  RefreshCw,
  Shield,
  Target,
  Zap,
  Play,
  Plus,
  Trash2,
  Info,
  ChevronLeft,
} from "lucide-react";
import type {
  AgentConfig,
  DemoAgentId,
  EvalCategory,
  AccuracyTestCase,
  RunConfig,
} from "@/lib/frontend-types";
import { DEMO_AGENTS } from "@/lib/frontend-types";

/* ───── Agent source tabs ───── */
type AgentSource = "demo" | "http" | "openai";

const agentIcons: Record<DemoAgentId, React.ElementType> = {
  "reliable-support": ShieldCheck,
  "fragile-support": ShieldAlert,
  "structured-data": Braces,
};

/* ───── Page ───── */
function WorkbenchContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const autostartedRef = useRef(false);

  // Agent selection
  const preselected = searchParams.get("agent") as DemoAgentId | null;
  const autostart = searchParams.get("autostart") === "true";
  const [agentSource, setAgentSource] = useState<AgentSource>(
    preselected ? "demo" : "demo"
  );
  const [selectedDemo, setSelectedDemo] = useState<DemoAgentId>(
    preselected || "fragile-support"
  );

  // HTTP config
  const [httpEndpoint, setHttpEndpoint] = useState("");

  // OpenAI config
  const [openaiBaseUrl, setOpenaiBaseUrl] = useState(
    "https://api.openai.com/v1"
  );
  const [openaiModel, setOpenaiModel] = useState("gpt-4o-mini");
  const [openaiApiKey, setOpenaiApiKey] = useState("");
  const [openaiSystemPrompt, setOpenaiSystemPrompt] = useState("");

  // Eval categories
  const [categories, setCategories] = useState<Record<EvalCategory, boolean>>({
    reliability: true,
    robustness: true,
    accuracy: true,
    performance: true,
  });

  // Settings
  const [reliabilityReps, setReliabilityReps] = useState(3);
  const [latencyTarget, setLatencyTarget] = useState(3000);

  // Accuracy test cases
  const [accuracyTests, setAccuracyTests] = useState<AccuracyTestCase[]>([]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const addAccuracyTest = useCallback(() => {
    setAccuracyTests((prev) => [
      ...prev,
      {
        id: `custom-${Date.now()}`,
        name: "",
        input: "",
        evaluator: "contains",
        expected: "",
      },
    ]);
  }, []);

  const removeAccuracyTest = useCallback((id: string) => {
    setAccuracyTests((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const updateAccuracyTest = useCallback(
    (id: string, field: keyof AccuracyTestCase, value: string) => {
      setAccuracyTests((prev) =>
        prev.map((t) => (t.id === id ? { ...t, [field]: value } : t))
      );
    },
    []
  );

  const buildAgentConfig = (): AgentConfig | null => {
    if (agentSource === "demo") {
      return { type: "demo", agentId: selectedDemo };
    }
    if (agentSource === "http") {
      if (!httpEndpoint.trim()) return null;
      return { type: "http", endpoint: httpEndpoint.trim() };
    }
    if (agentSource === "openai") {
      if (!openaiApiKey.trim() || !openaiModel.trim()) return null;
      return {
        type: "openai-compatible",
        baseUrl: openaiBaseUrl.trim(),
        model: openaiModel.trim(),
        apiKey: openaiApiKey.trim(),
        systemPrompt: openaiSystemPrompt.trim() || undefined,
      };
    }
    return null;
  };

  const handleSubmit = async () => {
    setError(null);
    const agent = buildAgentConfig();
    if (!agent) {
      setError("Please complete the agent configuration.");
      return;
    }

    const selectedCategories = (
      Object.entries(categories) as [EvalCategory, boolean][]
    )
      .filter(([, v]) => v)
      .map(([k]) => k);

    if (selectedCategories.length === 0) {
      setError("Select at least one evaluation category.");
      return;
    }

    const config: RunConfig = {
      agent,
      categories: selectedCategories,
      reliabilityRepetitions: reliabilityReps,
      accuracyTests: accuracyTests.filter(
        (t) => t.name && t.input && t.expected
      ),
      performanceLatencyTarget: latencyTarget,
    };

    setIsSubmitting(true);

    try {
      const res = await fetch("/api/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ config }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Server error: ${res.status}`);
      }

      const data = await res.json();
      router.push(`/app/run/${data.runId}`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to start evaluation run."
      );
      setIsSubmitting(false);
    }
  };

  useEffect(() => {
    if (autostart && !autostartedRef.current) {
      autostartedRef.current = true;
      handleSubmit();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autostart]);

  const categoryMeta: {
    key: EvalCategory;
    icon: React.ElementType;
    label: string;
    desc: string;
    color: string;
  }[] = [
    {
      key: "reliability",
      icon: RefreshCw,
      label: "Reliability",
      desc: "Test output consistency across repeated executions",
      color: "text-blue-600",
    },
    {
      key: "robustness",
      icon: Shield,
      label: "Robustness",
      desc: "Test adversarial inputs and prompt injection",
      color: "text-amber-600",
    },
    {
      key: "accuracy",
      icon: Target,
      label: "Accuracy",
      desc: "Validate outputs against expected results",
      color: "text-emerald-600",
    },
    {
      key: "performance",
      icon: Zap,
      label: "Performance",
      desc: "Measure latency, tokens and cost",
      color: "text-purple-600",
    },
  ];

  return (
    <div className="min-h-screen bg-background">
      {/* ── Nav ── */}
      <nav className="sticky top-0 z-50 border-b border-border bg-background/80 backdrop-blur-sm">
        <div className="max-w-5xl mx-auto px-6 h-14 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-primary" />
            <span className="font-bold text-lg tracking-tight">
              Agent<span className="text-primary">Breakr</span>
            </span>
          </Link>
          <Link
            href="/"
            className="text-sm text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Back
          </Link>
        </div>
      </nav>

      <main className="max-w-5xl mx-auto px-6 py-10">
        <div className="mb-8">
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground">
            Agent Workbench
          </h1>
          <p className="mt-2 text-muted-foreground">
            Configure your agent and evaluation settings, then launch a test
            run.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* ── Left: Agent config ── */}
          <div className="lg:col-span-2 space-y-6">
            {/* Agent source tabs */}
            <div className="border border-border rounded-xl bg-card overflow-hidden">
              <div className="flex border-b border-border">
                {(
                  [
                    {
                      key: "demo" as AgentSource,
                      label: "Demo Agents",
                      icon: Play,
                    },
                    {
                      key: "http" as AgentSource,
                      label: "HTTP Endpoint",
                      icon: Globe,
                    },
                    {
                      key: "openai" as AgentSource,
                      label: "OpenAI Compatible",
                      icon: Settings2,
                    },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    onClick={() => setAgentSource(tab.key)}
                    className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 text-sm font-medium transition-colors border-b-2 ${
                      agentSource === tab.key
                        ? "border-primary text-primary bg-primary/5"
                        : "border-transparent text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <tab.icon className="h-4 w-4" />
                    <span className="hidden sm:inline">{tab.label}</span>
                  </button>
                ))}
              </div>

              <div className="p-5">
                {agentSource === "demo" && (
                  <div className="space-y-3">
                    {DEMO_AGENTS.map((agent) => {
                      const Icon = agentIcons[agent.id];
                      return (
                        <button
                          key={agent.id}
                          onClick={() => setSelectedDemo(agent.id)}
                          className={`w-full text-left border rounded-lg p-4 transition-all ${
                            selectedDemo === agent.id
                              ? "border-primary bg-primary/5 ring-1 ring-primary/20"
                              : "border-border hover:border-primary/30"
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <div
                              className={`mt-0.5 p-2 rounded-lg ${
                                selectedDemo === agent.id
                                  ? "bg-primary/10"
                                  : "bg-muted"
                              }`}
                            >
                              <Icon
                                className={`h-5 w-5 ${
                                  selectedDemo === agent.id
                                    ? "text-primary"
                                    : "text-muted-foreground"
                                }`}
                              />
                            </div>
                            <div className="flex-1 min-w-0">
                              <h3 className="font-semibold text-foreground text-sm">
                                {agent.name}
                              </h3>
                              <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                                {agent.description}
                              </p>
                              <div className="flex gap-1.5 mt-2">
                                {agent.tags.map((tag) => (
                                  <span
                                    key={tag}
                                    className="text-[10px] font-medium text-muted-foreground bg-muted px-2 py-0.5 rounded-full"
                                  >
                                    {tag}
                                  </span>
                                ))}
                              </div>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {agentSource === "http" && (
                  <div className="space-y-4">
                    <div className="flex items-start gap-2 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                      <Info className="h-4 w-4 text-blue-600 mt-0.5 shrink-0" />
                      <p className="text-xs text-blue-700 leading-relaxed">
                        Your endpoint should accept POST requests with a JSON
                        body containing <code className="font-mono bg-blue-100 px-1 rounded">{`{ "input": "..." }`}</code> and return{" "}
                        <code className="font-mono bg-blue-100 px-1 rounded">{`{ "output": "..." }`}</code>.
                      </p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-foreground mb-1.5">
                        Endpoint URL
                      </label>
                      <input
                        type="url"
                        placeholder="https://your-api.com/agent"
                        value={httpEndpoint}
                        onChange={(e) => setHttpEndpoint(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring/20 focus:border-ring"
                      />
                    </div>
                  </div>
                )}

                {agentSource === "openai" && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-foreground mb-1.5">
                          Base URL
                        </label>
                        <input
                          type="url"
                          value={openaiBaseUrl}
                          onChange={(e) => setOpenaiBaseUrl(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring/20 focus:border-ring"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-foreground mb-1.5">
                          Model
                        </label>
                        <input
                          type="text"
                          value={openaiModel}
                          onChange={(e) => setOpenaiModel(e.target.value)}
                          placeholder="gpt-4o-mini"
                          className="w-full px-3 py-2 rounded-lg border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring/20 focus:border-ring"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-foreground mb-1.5">
                        API Key
                      </label>
                      <input
                        type="password"
                        value={openaiApiKey}
                        onChange={(e) => setOpenaiApiKey(e.target.value)}
                        placeholder="sk-..."
                        className="w-full px-3 py-2 rounded-lg border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring/20 focus:border-ring"
                      />
                      <p className="text-xs text-muted-foreground mt-1">
                        Your key is sent to our server for execution and never stored.
                      </p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-foreground mb-1.5">
                        System Prompt{" "}
                        <span className="text-muted-foreground font-normal">
                          (optional)
                        </span>
                      </label>
                      <textarea
                        value={openaiSystemPrompt}
                        onChange={(e) => setOpenaiSystemPrompt(e.target.value)}
                        placeholder="You are a helpful customer support agent..."
                        rows={3}
                        className="w-full px-3 py-2 rounded-lg border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring/20 focus:border-ring resize-none"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Custom accuracy tests */}
            {categories.accuracy && (
              <div className="border border-border rounded-xl bg-card p-5">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="font-semibold text-foreground text-sm">
                      Custom Accuracy Tests
                    </h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Add your own test cases. Built-in tests run automatically.
                    </p>
                  </div>
                  <button
                    onClick={addAccuracyTest}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:text-primary/80 transition-colors"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Test
                  </button>
                </div>
                {accuracyTests.length === 0 ? (
                  <p className="text-xs text-muted-foreground italic py-4 text-center">
                    No custom tests added. Built-in accuracy tests will still
                    run.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {accuracyTests.map((test) => (
                      <div
                        key={test.id}
                        className="border border-border rounded-lg p-4 space-y-3 relative"
                      >
                        <button
                          onClick={() => removeAccuracyTest(test.id)}
                          className="absolute top-3 right-3 text-muted-foreground hover:text-destructive transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                        <input
                          type="text"
                          placeholder="Test name"
                          value={test.name}
                          onChange={(e) =>
                            updateAccuracyTest(test.id, "name", e.target.value)
                          }
                          className="w-full px-3 py-2 rounded-lg border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring/20"
                        />
                        <textarea
                          placeholder="Input to send to the agent"
                          value={test.input}
                          onChange={(e) =>
                            updateAccuracyTest(test.id, "input", e.target.value)
                          }
                          rows={2}
                          className="w-full px-3 py-2 rounded-lg border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring/20 resize-none"
                        />
                        <div className="flex gap-3">
                          <select
                            value={test.evaluator}
                            onChange={(e) =>
                              updateAccuracyTest(
                                test.id,
                                "evaluator",
                                e.target.value
                              )
                            }
                            className="px-3 py-2 rounded-lg border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring/20"
                          >
                            <option value="contains">Contains</option>
                            <option value="exact">Exact Match</option>
                            <option value="regex">Regex</option>
                            <option value="json-schema">JSON Schema</option>
                          </select>
                          <input
                            type="text"
                            placeholder="Expected value"
                            value={test.expected}
                            onChange={(e) =>
                              updateAccuracyTest(
                                test.id,
                                "expected",
                                e.target.value
                              )
                            }
                            className="flex-1 px-3 py-2 rounded-lg border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring/20"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* ── Right: Eval settings ── */}
          <div className="space-y-6">
            {/* Eval categories */}
            <div className="border border-border rounded-xl bg-card p-5">
              <h3 className="font-semibold text-foreground text-sm mb-4">
                Evaluation Categories
              </h3>
              <div className="space-y-2">
                {categoryMeta.map((cat) => (
                  <label
                    key={cat.key}
                    className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-all ${
                      categories[cat.key]
                        ? "border-primary/30 bg-primary/5"
                        : "border-border hover:border-border"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={categories[cat.key]}
                      onChange={(e) =>
                        setCategories((prev) => ({
                          ...prev,
                          [cat.key]: e.target.checked,
                        }))
                      }
                      className="sr-only"
                    />
                    <div
                      className={`w-4 h-4 rounded border-2 flex items-center justify-center transition-colors ${
                        categories[cat.key]
                          ? "border-primary bg-primary"
                          : "border-zinc-300"
                      }`}
                    >
                      {categories[cat.key] && (
                        <svg
                          className="w-2.5 h-2.5 text-white"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                          strokeWidth={3}
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M5 13l4 4L19 7"
                          />
                        </svg>
                      )}
                    </div>
                    <cat.icon className={`h-4 w-4 ${cat.color}`} />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-foreground">
                        {cat.label}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {cat.desc}
                      </div>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            {/* Settings */}
            <div className="border border-border rounded-xl bg-card p-5 space-y-4">
              <h3 className="font-semibold text-foreground text-sm">
                Settings
              </h3>

              {categories.reliability && (
                <div>
                  <label className="block text-sm font-medium text-foreground mb-1.5">
                    Reliability Repetitions
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={reliabilityReps}
                    onChange={(e) =>
                      setReliabilityReps(
                        Math.max(1, Math.min(10, parseInt(e.target.value) || 1))
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring/20"
                  />
                  <p className="text-xs text-muted-foreground mt-1">
                    How many times each input is sent (1–10)
                  </p>
                </div>
              )}

              {categories.performance && (
                <div>
                  <label className="block text-sm font-medium text-foreground mb-1.5">
                    Latency Target (ms)
                  </label>
                  <input
                    type="number"
                    min={100}
                    max={30000}
                    step={100}
                    value={latencyTarget}
                    onChange={(e) =>
                      setLatencyTarget(
                        Math.max(
                          100,
                          Math.min(30000, parseInt(e.target.value) || 3000)
                        )
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring/20"
                  />
                  <p className="text-xs text-muted-foreground mt-1">
                    p95 latency target for performance scoring
                  </p>
                </div>
              )}
            </div>

            {/* Launch button */}
            <div>
              {error && (
                <div className="mb-3 p-3 border border-red-200 bg-red-50 rounded-lg text-xs text-red-700">
                  {error}
                </div>
              )}
              <button
                onClick={handleSubmit}
                disabled={isSubmitting}
                className="w-full inline-flex items-center justify-center gap-2 bg-primary text-primary-foreground font-semibold px-6 py-3 rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSubmitting ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    Starting...
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" />
                    Run Evaluation
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function WorkbenchPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background flex items-center justify-center">
          <p className="text-sm text-muted-foreground">Loading workbench...</p>
        </div>
      }
    >
      <WorkbenchContent />
    </Suspense>
  );
}
