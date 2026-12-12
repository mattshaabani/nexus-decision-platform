import type { DecisionDetail } from "./api";

export type DemoQueueItem = {
  decision_id: string;
  outcome: "approve" | "refer" | "decline";
  probability: number;
  stage: string;
  updated_at: string;
  model_version: string;
};

export const demoQueue: DemoQueueItem[] = [
  {
    decision_id: "DEMO-1042",
    outcome: "approve",
    probability: 0.024,
    stage: "تصمیم ثبت شد",
    updated_at: "۱۰:۴۲",
    model_version: "scorecard-v0.1.0",
  },
  {
    decision_id: "DEMO-1041",
    outcome: "refer",
    probability: 0.128,
    stage: "نیازمند بررسی",
    updated_at: "۱۰:۳۸",
    model_version: "scorecard-v0.1.0",
  },
  {
    decision_id: "DEMO-1040",
    outcome: "decline",
    probability: 0.211,
    stage: "نتیجه ثبت شد",
    updated_at: "۱۰:۲۹",
    model_version: "scorecard-v0.1.0",
  },
  {
    decision_id: "DEMO-1039",
    outcome: "refer",
    probability: 0.094,
    stage: "منتظر بررسی",
    updated_at: "۰۹:۵۱",
    model_version: "scorecard-v0.1.0",
  },
  {
    decision_id: "DEMO-1038",
    outcome: "approve",
    probability: 0.031,
    stage: "تصمیم ثبت شد",
    updated_at: "۰۹:۳۴",
    model_version: "scorecard-v0.1.0",
  },
];

export const demoDecisionDetails: Record<string, DecisionDetail> = {
  "DEMO-1042": {
    decision_id: "DEMO-1042",
    person_id: "sample-person-1042",
    model_version: "scorecard-v0.1.0",
    score: 721.6,
    probability: 0.024,
    outcome: "approve",
    reason_codes: ["RC:STABLE_PROFILE"],
    features: { income: 82000, age: 34, utilisation: 0.18 },
    lgd: 0.45,
    ead: 12000,
    expected_loss: 129.6,
    policy_version: "policy-v1",
    override: false,
    created_at: "2026-12-12T10:42:00+03:30",
  },
  "DEMO-1041": {
    decision_id: "DEMO-1041",
    person_id: "sample-person-1041",
    model_version: "scorecard-v0.1.0",
    score: 612.3,
    probability: 0.128,
    outcome: "refer",
    reason_codes: ["RC:HIGH_UTILISATION"],
    features: { income: 58000, age: 29, utilisation: 0.72 },
    lgd: 0.45,
    ead: 10000,
    expected_loss: 576,
    policy_version: "policy-v1",
    override: false,
    created_at: "2026-12-12T10:38:00+03:30",
  },
  "DEMO-1040": {
    decision_id: "DEMO-1040",
    person_id: "sample-person-1040",
    model_version: "scorecard-v0.1.0",
    score: 548.1,
    probability: 0.211,
    outcome: "decline",
    reason_codes: ["RC:LOW_INCOME", "RC:HIGH_UTILISATION"],
    features: { income: 39000, age: 41, utilisation: 0.81 },
    lgd: 0.45,
    ead: 9000,
    expected_loss: 854.55,
    policy_version: "policy-v1",
    override: false,
    created_at: "2026-12-12T10:29:00+03:30",
  },
  "DEMO-1039": {
    decision_id: "DEMO-1039",
    person_id: "sample-person-1039",
    model_version: "scorecard-v0.1.0",
    score: 641.2,
    probability: 0.094,
    outcome: "refer",
    reason_codes: ["RC:AGE_BAND"],
    features: { income: 65000, age: 23, utilisation: 0.34 },
    lgd: 0.45,
    ead: 11000,
    expected_loss: 465.3,
    policy_version: "policy-v1",
    override: false,
    created_at: "2026-12-12T09:51:00+03:30",
  },
  "DEMO-1038": {
    decision_id: "DEMO-1038",
    person_id: "sample-person-1038",
    model_version: "scorecard-v0.1.0",
    score: 704.8,
    probability: 0.031,
    outcome: "approve",
    reason_codes: ["RC:STABLE_PROFILE"],
    features: { income: 74000, age: 37, utilisation: 0.22 },
    lgd: 0.45,
    ead: 8500,
    expected_loss: 118.575,
    policy_version: "policy-v1",
    override: false,
    created_at: "2026-12-12T09:34:00+03:30",
  },
};

export function outcomeLabel(outcome: string): string {
  const value = outcome.toLowerCase();
  if (value.includes("approve")) return "تأیید";
  if (value.includes("refer")) return "ارجاع";
  if (value.includes("decline")) return "رد";
  return outcome;
}

export function outcomeTone(outcome: string): string {
  const value = outcome.toLowerCase();
  if (value.includes("approve")) return "positive";
  if (value.includes("refer")) return "warning";
  return "negative";
}

export function formatNumber(value: number, maximumFractionDigits = 0): string {
  return new Intl.NumberFormat("fa-IR", { maximumFractionDigits }).format(value);
}
