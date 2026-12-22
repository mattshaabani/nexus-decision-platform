const API_BASE = import.meta.env.VITE_API_BASE ?? "http://127.0.0.1:8000";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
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
  decision_id: string;
  outcome: string;
  explanation: string;
  citations: Array<{
    chunk_id: string;
    title: string;
    source: string;
    score: number;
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


export type DecisionDetail = {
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
  override?: boolean;
  created_at?: string;
};

export const api = {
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
  score: (body: {
    person_id: string;
    income: number;
    age: number;
    utilisation: number;
    ead?: number;
  }) =>
    request<ScoreResponse>("/score", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  decision: (id: string) =>
    request<DecisionDetail>(`/decisions/${encodeURIComponent(id)}`),
  replay: (id: string) =>
    request<Record<string, unknown>>(
      `/decisions/${encodeURIComponent(id)}/replay`,
      {
        method: "POST",
        body: JSON.stringify({ mode: "counterfactual" }),
      }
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