/** Public runtime configuration. Set values in .env.local, never in components. */
export const runtimeConfig = {
  apiBaseUrl: (process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000").replace(/\/$/, ""),
  wsBaseUrl: process.env.NEXT_PUBLIC_WS_BASE_URL?.replace(/\/$/, ""),
};

export function getWebSocketBaseUrl() {
  if (runtimeConfig.wsBaseUrl) return runtimeConfig.wsBaseUrl;

  return runtimeConfig.apiBaseUrl.replace(/^http/, "ws");
}
