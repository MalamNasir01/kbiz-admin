import createClient, { type Middleware } from "openapi-fetch";
import type { paths } from "./schema";

export function readCookie(name: string): string {
  if (typeof document === "undefined") return "";
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : "";
}

const csrfMiddleware: Middleware = {
  async onRequest({ request }) {
    const method = request.method.toUpperCase();
    if (!["GET", "HEAD", "OPTIONS", "TRACE"].includes(method)) {
      const token = readCookie("kbiz_csrftoken");
      if (token) {
        request.headers.set("X-CSRFToken", token);
      }
    }
    return request;
  },
};

export const apiClient = createClient<paths>({
  baseUrl: import.meta.env.VITE_API_BASE_URL || "",
  credentials: "include",
});

apiClient.use(csrfMiddleware);

export async function ensureCsrfCookie(): Promise<void> {
  if (!readCookie("kbiz_csrftoken")) {
    await apiClient.GET("/api/v1/auth/csrf/");
  }
}
