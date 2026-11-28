"use client";

import { ReportView } from "@/components/report/report-view";
import { DEMO_REPORT } from "@/lib/fixtures";

export default function DemoPage() {
  return <ReportView report={DEMO_REPORT} isDemo />;
}
