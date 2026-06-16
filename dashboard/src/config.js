export const DOM_THRESHOLDS = {
  fresh: 21,
  normal: 60,
  stale: 90,
};

export const STAGES = [
  { key: "inbox", label: "Inbox", color: "var(--stage-inbox)" },
  { key: "hold", label: "Hold", color: "var(--stage-hold)" },
  { key: "consider", label: "Consider", color: "var(--stage-consider)" },
  { key: "untoured", label: "Untoured", color: "var(--stage-l2)" },
  { key: "toured", label: "Toured", color: "var(--stage-toured)" },
  { key: "pass", label: "Pass", color: "var(--stage-pass)" },
];

export const SORT_OPTIONS = [
  { value: "first_seen_at", label: "Date Added" },
  { value: "price", label: "Price" },
  { value: "days_on_market", label: "Days on Market" },
  { value: "beds", label: "Beds" },
  { value: "baths", label: "Baths" },
  { value: "sqft", label: "Sqft" },
  { value: "lot_acres", label: "Lot Acres" },
  { value: "city", label: "City" },
  { value: "zip", label: "Zip" },
  { value: "property_type", label: "Type" },
];

export function isNewListing(firstSeenAt) {
  const hoursSinceFirstSeen =
    (Date.now() - new Date(firstSeenAt).getTime()) / (1000 * 60 * 60);
  return hoursSinceFirstSeen <= 24;
}

export function hasPriceDrop(currentPrice, priceHistory) {
  if (!priceHistory || priceHistory.length === 0) return null;
  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const recentHistory = priceHistory
    .filter((p) => new Date(p.recorded_at).getTime() >= sevenDaysAgo)
    .sort((a, b) => new Date(a.recorded_at) - new Date(b.recorded_at));
  if (recentHistory.length === 0) return null;
  const oldestRecentPrice = recentHistory[0].price;
  if (currentPrice < oldestRecentPrice) {
    return { dropped: true, delta: oldestRecentPrice - currentPrice };
  }
  return null;
}

export function getDomClass(days) {
  if (days == null) return "";
  if (days <= DOM_THRESHOLDS.fresh) return "dom-fresh";
  if (days <= DOM_THRESHOLDS.normal) return "dom-normal";
  if (days <= DOM_THRESHOLDS.stale) return "dom-stale";
  return "dom-negotiate";
}

export function getDomLabel(days) {
  if (days == null) return "";
  if (days <= DOM_THRESHOLDS.fresh) return `${days}d`;
  if (days <= DOM_THRESHOLDS.normal) return `${days}d — leverage`;
  if (days <= DOM_THRESHOLDS.stale) return `${days}d — negotiate`;
  return `${days}d — why?`;
}

export function formatPrice(price) {
  if (price == null) return "—";
  return `$${price.toLocaleString()}`;
}
