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
      { method: "POST" }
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