const BASE = "/api";
const MAX_RETRIES = 1;
const RETRY_DELAY = 1500;
const TIMEOUT_MS = 10000;

async function singleRequest(path, options = {}, externalSignal) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);

  function onExternalAbort() {
    controller.abort();
  }
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timeout);
      throw new DOMException("Aborted", "AbortError");
    }
    externalSignal.addEventListener("abort", onExternalAbort);
  }

  try {
    const res = await fetch(`${BASE}${path}`, {
      headers: { "Content-Type": "application/json" },
      redirect: "manual",
      signal: controller.signal,
      ...options,
    });
    if (res.type === "opaqueredirect" || res.status === 0 || res.status === 302) {
      window.location.reload();
      throw new Error("Session expired, re-authenticating...");
    }
    if (!res.ok) {
      const ct = res.headers.get("content-type") || "";
      if (ct.includes("text/html")) {
        window.location.reload();
        throw new Error("Session expired, re-authenticating...");
      }
      const text = await res.text();
      throw new Error(`API error ${res.status}: ${text}`);
    }
    return res.json();
  } finally {
    clearTimeout(timeout);
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}

async function request(path, options = {}, externalSignal) {
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      return await singleRequest(path, options, externalSignal);
    } catch (err) {
      if (externalSignal?.aborted) throw err;
      const isRetriable =
        err.name === "AbortError" ||
        err.name === "TypeError" ||
        (err.message && err.message.includes("API error 5"));
      if (attempt < MAX_RETRIES && isRetriable) {
        await new Promise((r) => setTimeout(r, RETRY_DELAY));
        continue;
      }
      throw err;
    }
  }
}

export function fetchListings(params = {}, signal) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v != null && v !== "") qs.set(k, v);
  }
  const query = qs.toString();
  return request(`/listings${query ? `?${query}` : ""}`, {}, signal);
}

export function fetchListing(id) {
  return request(`/listings/${encodeURIComponent(id)}`);
}

export function updateListing(id, fields) {
  return request(`/listings/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(fields),
  });
}

export function deleteListing(id) {
  return request(`/listings/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function addListing(data) {
  return request("/listings", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function fetchStats(signal) {
  return request("/stats", {}, signal);
}

export function fetchRuns() {
  return request("/runs");
}
