import { getWebSocketBaseUrl, runtimeConfig } from "@/lib/config";

export type BackendHealth = {
  status: "ok" | "degraded";
  service?: string;
  version?: string;
};

export type BackendStatus = {
  device?: string;
  model?: string;
  gpu?: string;
  uptimeSeconds?: number;
};

export type InferenceSession = {
  id: string;
  websocketPath?: string;
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${runtimeConfig.apiBaseUrl}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });

  if (!response.ok) throw new Error(`Backend returned ${response.status}`);
  return response.json() as Promise<T>;
}

/** FastAPI integration contract. Calls are only made by the UI when needed. */
export const inferenceApi = {
  health: () => request<BackendHealth>("/health"),
  status: () => request<BackendStatus>("/status"),
  createSession: (payload: { mode: "rgb" | "skeleton" | "side-by-side" }) =>
    request<InferenceSession>("/inference/sessions", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  websocketUrl: (sessionId: string, websocketPath?: string) =>
    websocketPath ? `${getWebSocketBaseUrl()}${websocketPath}` : `${getWebSocketBaseUrl()}/ws/inference/${sessionId}`,
};
