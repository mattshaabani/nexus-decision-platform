import { apiFetch } from "./identity";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await apiFetch(path,init);
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`${res.status}: ${text}`);
  }
  return res.json() as Promise<T>;
}

export type ScoreResponse = {
  decision_id: string;
  person_id: string;
  model_version: string;
  score: number;
  probability: number;
  outcome: string;
  reason_codes: string[];
  lgd?: number;
  ead?: number;
  expected_loss?: number;
  policy_version?: string;
};

export type Champion = {
  model_version: string;
  metrics: Record<string, number>;
  extra?: Record<string, unknown>;
};

export type ResearchCreditBenchmark = {
  available: boolean;
  research_only: boolean;
  source: string;
  source_url: string;
  doi: string;
  license: string;
  target_description: string;
  geography: string;
  observation_period: string;
  temporal_holdout: boolean;
  split_method: string;
  counts: Record<string, number>;
  raw_input_features: string[];
  feature_defaults: Record<string, number>;
  models: Record<
    string,
    {
      model_version: string;
      validation_metrics: Record<string, number>;
      test_metrics: Record<string, number>;
    }
  >;
  constant_prevalence_baseline: {
    probability: number;
    validation_metrics: Record<string, number>;
    test_metrics: Record<string, number>;
  };
  selected_model_key: string;
  selection_metric: string;
  selected_test_gini_ci_95: {
    low: number;
    high: number;
    n_boot: number;
  };
  fairness_by_sex_audit_only: Record<
    string,
    {
      n: number;
      observed_default_rate: number;
      mean_predicted_probability: number;
      gini: number;
      brier: number;
      log_loss: number;
    }
  >;
  mlflow_run_id: string;
};

export type ResearchBenchmarkPrediction = {
  research_only: boolean;
  decision_created: boolean;
  model_key: string;
  model_version: string;
  probability: number;
  target_description: string;
};

export type ExplainResponse = {
  guarantee_revision?: number | null;
  decision_id: string;
  outcome: string;
  explanation: string;
  citations: Array<{
    chunk_id: string;
    title: string;
    source: string;
    score?: number;
    recorded_at?: string;
    excerpt: string;
  }>;
  model: string;
  provider: string;
  provider_mode: string;
  cached: boolean;
  cost_usd: number;
  grounding: string;
  retrieval_status: string;
  citation_status: string;
  cited_chunk_ids: string[];
};

export type SupportStatus = {
  llm_mode: string;
  llm_provider: string;
  retrieval_backend: string;
  policy_chunk_count: number;
};

export type FPAResponse = {
  summary: string;
  citations?: Array<{
    chunk_id: string;
    title: string;
    source: string;
    score: number;
  }>;
  model: string;
  cached: boolean;
  cost_usd: number;
  grounding: string;
};

export type Plan = {
  plan_id: "short-v1" | "extended-v1";
  installments: number;
  guarantee_required: boolean;
};

export type GuaranteeEvent = {
  revision: number;
  status: "received" | "verified" | "correction";
  recorded_at: string;
};

export type DecisionDetail = {
  guarantee_history?: GuaranteeEvent[];
  plan?: Plan | null;
  decision_id: string;
  person_id: string;
  model_version: string;
  score: number;
  probability: number;
  outcome: string;
  reason_codes: string[];
  features?: Record<string, number>;
  lgd?: number;
  ead?: number;
  expected_loss?: number;
  policy_version?: string;
  policy_config?: {
    approve_max_pd: number;
    refer_max_pd: number;
    default_lgd: number;
  } | null;
  override?: boolean;
  created_at?: string;
};

export type ApplicationResult = {
  plan?: Plan;
  decision_id: string;
  outcome: "approve" | "refer" | "decline";
  guidance: { title: string; text: string; source: string }[];
};

export type CaseRow = Pick<
  ScoreResponse,
  "decision_id" | "person_id" | "outcome" | "probability" | "model_version"
> & { guarantee_status?: GuaranteeEvent["status"] | null; created_at: string; guarantee_required?: boolean | null };

export type GuideTopic = "improve" | "amount" | "review";
export type Cursor = [string, string];
export type CaseFilter = {
  person_id?: string;
  decision_id?: string;
  outcome?: string;
  guarantee_required?: boolean;
};

export type Thresholds = { approve_max_pd: number; refer_max_pd: number };
export type PolicyOutcome = "approve" | "refer" | "decline";
export type PolicyPreview = {
  count: number;
  changed: number;
  model_count: number;
  version: string;
  first_at: string | null;
  last_at: string | null;
  current: Thresholds;
  proposed: Thresholds;
  transitions: Record<PolicyOutcome, Record<PolicyOutcome, number>>;
};

export const api = {
  previewPolicy: (proposed?: Thresholds, signal?: AbortSignal) =>
    request<PolicyPreview>("/policy/preview", {
      method: "POST",
      body: JSON.stringify({ proposed }),
      signal,
    }),
  search: (filter: CaseFilter, before: Cursor | null, signal: AbortSignal) =>
    request<{ items: CaseRow[]; next: Cursor | null }>("/decisions/search", {
      method: "POST",
      signal,
      body: JSON.stringify({ ...filter, before }),
    }),
  guidance: (topic: GuideTopic) =>
    request<{ text: string; source: string }>("/applications/guidance", {
      method: "POST",
      body: JSON.stringify({ topic }),
      signal: AbortSignal.timeout(8000),
    }),
  dashboard: (signal: AbortSignal) => request<{
    items: CaseRow[];
    counts: Record<"approve" | "refer" | "decline", number>;
    guaranteed: number;
  }>("/dashboard", {signal}),
  apply: (
    key: string,
    body: { income: number; age: number; utilisation: number; ead: number; plan_id?: Plan['plan_id'] },
  ) =>
    request<ApplicationResult>("/applications", {
      method: "POST",
      headers: { "Idempotency-Key": key },
      signal: AbortSignal.timeout(15000),
      body: JSON.stringify(body),
    }),
  health: () => request<{ status: string; version: string }>("/health"),
  champion: () => request<Champion>("/champion"),
  researchCreditBenchmark: () =>
    request<ResearchCreditBenchmark>("/research/credit-benchmark"),
  scoreResearchCreditBenchmark: (body: {
    model_key: string;
    features: Record<string, number>;
  }) =>
    request<ResearchBenchmarkPrediction>("/research/credit-benchmark/score", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  supportStatus: () => request<SupportStatus>("/support/status"),
  explain: (decision_id: string, question: string) =>
    request<ExplainResponse>("/support/explain", {
      method: "POST",
      body: JSON.stringify({ decision_id, question }),
    }),
  score: (key: string, body: {
    person_id: string;
    income: number;
    age: number;
    utilisation: number;
    ead?: number;
  }) =>
    request<ScoreResponse>("/score", {
      headers: { "Idempotency-Key": key },
      signal: AbortSignal.timeout(15000),
      method: "POST",
      body: JSON.stringify(body),
    }),
  reviewGuarantee: (id: string, status: GuaranteeEvent["status"], revision: number) =>
    request<GuaranteeEvent[]>(`/decisions/${encodeURIComponent(id)}/guarantee`, {
      method: "POST",
      body: JSON.stringify({ status, revision }),
    }),
  decision: (id: string) =>
    request<DecisionDetail>(`/decisions/${encodeURIComponent(id)}`),
  replay: (id: string, mode: "historical" | "counterfactual") =>
    request<Record<string, unknown>>(
      `/decisions/${encodeURIComponent(id)}/replay`,
      {
        method: "POST",
        body: JSON.stringify({ mode }),
      },
    ),

  fpaInvestigate: (body: {
    metric_name: string;
    actual: number;
    plan: number;
    period: string;
  }) =>
    request<FPAResponse>("/support/fpa-investigate", {
      method: "POST",
      body: JSON.stringify(body),
    }),
};
