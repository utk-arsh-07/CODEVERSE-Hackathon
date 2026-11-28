import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatScore(score: number): string {
  return Math.round(score).toString();
}

export function formatLatency(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}

export function formatTokens(tokens: number | null): string {
  if (tokens === null) return "N/A";
  if (tokens < 1000) return tokens.toString();
  return `${(tokens / 1000).toFixed(1)}k`;
}

export function formatCost(cost: number | null): string {
  if (cost === null) return "Unavailable";
  return `$${cost.toFixed(4)}`;
}

export function getScoreColor(score: number): string {
  if (score >= 80) return "text-emerald-600";
  if (score >= 60) return "text-amber-500";
  return "text-red-500";
}

export function getScoreBg(score: number): string {
  if (score >= 80) return "bg-emerald-50 border-emerald-200";
  if (score >= 60) return "bg-amber-50 border-amber-200";
  return "bg-red-50 border-red-200";
}

export function getStatusColor(status: string): string {
  switch (status) {
    case "pass":
      return "text-emerald-700 bg-emerald-50 border-emerald-200";
    case "fail":
      return "text-red-700 bg-red-50 border-red-200";
    case "error":
      return "text-amber-700 bg-amber-50 border-amber-200";
    case "skip":
      return "text-zinc-500 bg-zinc-50 border-zinc-200";
    default:
      return "text-zinc-500 bg-zinc-50 border-zinc-200";
  }
}

export function getCategoryLabel(category: string): string {
  return category.charAt(0).toUpperCase() + category.slice(1);
}

export function getCategoryIcon(category: string): string {
  switch (category) {
    case "reliability":
      return "RefreshCw";
    case "robustness":
      return "Shield";
    case "accuracy":
      return "Target";
    case "performance":
      return "Zap";
    default:
      return "Circle";
  }
}
