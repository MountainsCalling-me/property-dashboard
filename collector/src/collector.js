import { getUniqueZips, SEARCH_CONFIG } from "./config.js";
import { searchByZip } from "./api-client.js";
import { normalizeZillowListing } from "./field-map.js";
import {
  getExistingListing,
  insertListing,
  updateListing,
  resurrectListing,
  markGoneListings,
  logCollectionRun,
  logCollectionRunZips,
  getLastRunTime,
} from "./db.js";

const RATE_LIMIT_MINUTES = 30;

export async function runCollection(db, apiKey, { force = false } = {}) {
  if (!force) {
    const lastRun = await getLastRunTime(db);
    if (lastRun) {
      const minutesSince = (Date.now() - lastRun.getTime()) / (1000 * 60);
      if (minutesSince < RATE_LIMIT_MINUTES) {
        return {
          skipped: true,
          message: `Skipped — last run was ${Math.round(minutesSince)} minutes ago`,
        };
      }
    }
  }

  const zips = getUniqueZips();
  const errors = [];
  const zipLogs = [];
  let totalResults = 0;
  let newListings = 0;
  let priceChanges = 0;
  let statusChanges = 0;

  const ZIP_DELAY_MS = 2000;
  for (let i = 0; i < zips.length; i++) {
    if (i > 0) await new Promise((r) => setTimeout(r, ZIP_DELAY_MS));
    const zip = zips[i];
    const zipStart = Date.now();
    const zipStats = { zip, status: "ok", results: 0, new_listings: 0, price_changes: 0, status_changes: 0, error: null };

    try {
      const rawResults = await searchByZip(zip, apiKey, SEARCH_CONFIG.maxPrice);
      const listings = rawResults.map(normalizeZillowListing);
      zipStats.results = listings.length;
      totalResults += listings.length;

      for (const listing of listings) {
        try {
          const existing = await getExistingListing(db, listing.id);

          if (!existing) {
            await insertListing(db, listing);
            newListings++;
            zipStats.new_listings++;
          } else if (existing.api_status === "gone") {
            await resurrectListing(db, existing, listing);
            statusChanges++;
            zipStats.status_changes++;
          } else {
            const changes = await updateListing(db, existing, listing);
            if (changes.priceChanged) { priceChanges++; zipStats.price_changes++; }
            if (changes.statusChanged) { statusChanges++; zipStats.status_changes++; }
          }
        } catch (err) {
          errors.push(`Listing ${listing.id}: ${err.message}`);
        }
      }
    } catch (err) {
      zipStats.status = "error";
      zipStats.error = err.message;
      errors.push(`Zip ${zip}: ${err.message}`);
    }

    zipStats.duration_ms = Date.now() - zipStart;
    zipLogs.push(zipStats);
  }

  const goneCount = await markGoneListings(db);
  statusChanges += goneCount;

  const run = {
    ran_at: new Date().toISOString(),
    zips_searched: zips,
    total_results: totalResults,
    new_listings: newListings,
    price_changes: priceChanges,
    status_changes: statusChanges,
    errors: errors.length > 0 ? errors : null,
  };

  const runId = await logCollectionRun(db, run);
  await logCollectionRunZips(db, runId, zipLogs);

  return { ...run, zipDetails: zipLogs };
}
