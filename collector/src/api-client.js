const BASE_URL = "https://zillow.realtyapi.io";
const RESULTS_PER_PAGE = 41;

const MAX_RETRIES = 1;
const RETRY_DELAY_MS = 2000;

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function searchByZip(zip, apiKey, maxPrice) {
  const allResults = [];
  let page = 1;
  let totalPages = 1;

  while (page <= totalPages) {
    const zillowUrl = buildZillowUrl(zip, page, maxPrice);
    const data = await fetchWithRetry(zillowUrl, apiKey);

    const results = data.Results || [];
    allResults.push(...results);

    if (page === 1) {
      totalPages = data.totalPages || 1;
    }

    page++;
  }

  return allResults;
}

async function fetchWithRetry(zillowUrl, apiKey) {
  const url = new URL(`${BASE_URL}/search/byurl`);
  url.searchParams.set("url", zillowUrl);

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    if (attempt > 1) await delay(RETRY_DELAY_MS);

    const response = await fetch(url.toString(), {
      headers: { "x-realtyapi-key": apiKey },
    });

    if (!response.ok) {
      throw new Error(
        `RealtyAPI error ${response.status}: ${await response.text()}`
      );
    }

    const data = await response.json();

    if (data.error) {
      if (attempt < MAX_RETRIES) continue;
      throw new Error(`RealtyAPI error: ${data.error}`);
    }

    if (typeof data.message === "string" && data.message.startsWith("Error:")) {
      if (attempt < MAX_RETRIES) continue;
      throw new Error(`RealtyAPI error: ${data.message}`);
    }

    return data;
  }
}

function buildZillowUrl(zip, page, maxPrice) {
  const priceFilter = maxPrice ? `0-${maxPrice}_price/` : "";
  if (page <= 1) return `https://www.zillow.com/homes/${zip}_rb/${priceFilter}`;
  return `https://www.zillow.com/homes/${zip}_rb/${priceFilter}${page}_p/`;
}
