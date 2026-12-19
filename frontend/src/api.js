// HTTP client for the AWS API Gateway -> Step Functions -> DynamoDB backend

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/+$/, "");

async function request(path, options = {}) {
  if (!API_BASE_URL) {
    throw new Error("Missing VITE_API_BASE_URL in frontend/.env");
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });

  const rawText = await response.text();
  let data = {};
  if (rawText) {
    try {
      data = JSON.parse(rawText);
    } catch {
      data = { error: rawText };
    }
  }

  if (!response.ok) {
    const message =
      Array.isArray(data.errors) && data.errors.length > 0
        ? data.errors.join(" | ")
        : data.error || data.message || `Request failed with status ${response.status}`;

    const err = new Error(message);
    err.status = response.status;
    err.details = data;
    throw err;
  }

  return data;
}

export function fetchDemoWedding() {
  return request("/demo", { method: "GET" });
}

export function solveWeddingPlan({
  weddingId,
  tables,
  groups,
  previousAssignments = null,
  movePenaltyPerGuest = previousAssignments ? 60 : 0,
}) {
  return request("/solve", {
    method: "POST",
    body: JSON.stringify({
      weddingId,
      tables,
      groups,
      previousAssignments,
      movePenaltyPerGuest,
    }),
  });
}

export function fetchPlanHistory(weddingId) {
  return request(`/plans/${encodeURIComponent(weddingId)}`, { method: "GET" });
}

export function clearPlanHistory(weddingId) {
  return request(`/plans/${encodeURIComponent(weddingId)}`, { method: "DELETE" });
}