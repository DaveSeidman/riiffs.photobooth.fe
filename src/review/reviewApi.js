import { appConfig } from "../config.js";

export const reviewTokenKey = "lunar-review-token";

export function savedReviewToken() {
  return sessionStorage.getItem(reviewTokenKey) || localStorage.getItem(reviewTokenKey) || "";
}

export async function reviewRequest(path, token, options = {}) {
  const response = await fetch(`${appConfig.apiUrl}/api/reviews${path}`, {
    ...options,
    headers: { Authorization: `Bearer ${token}`, ...options.headers },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.message || `Review request failed (${response.status}).`);
  }
  return response;
}
