import { useState, useEffect, useCallback, useRef } from "react";
import { fetchListings, fetchStats } from "./api.js";
import { STAGES } from "./config.js";
import TopBar from "./components/TopBar.jsx";
import TableView from "./components/TableView.jsx";
import MapView from "./components/MapView.jsx";
import DetailPanel from "./components/DetailPanel.jsx";
import AddForm from "./components/AddForm.jsx";

const STAGE_MAP = Object.fromEntries(STAGES.map((s) => [s.key, s]));

export default function App() {
  const [listings, setListings] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [stageFilter, setStageFilter] = useState(null);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("first_seen_at");
  const [order, setOrder] = useState("DESC");

  const [selectedId, setSelectedId] = useState(null);
  const [showAdd, setShowAdd] = useState(false);
  const [view, setView] = useState("table");
  const [showOffMarket, setShowOffMarket] = useState(false);
  const [priceDropsOnly, setPriceDropsOnly] = useState(false);
  const [typeFilter, setTypeFilter] = useState("");

  const refreshController = useRef(null);

  const loadData = useCallback(async () => {
    if (refreshController.current) {
      refreshController.current.abort();
    }
    const controller = new AbortController();
    refreshController.current = controller;

    try {
      setError(null);
      const params = { sort, order };
      if (stageFilter) params.stage = stageFilter;
      if (search.trim()) params.search = search.trim();

      const [listingsRes, statsRes] = await Promise.all([
        fetchListings(params, controller.signal),
        fetchStats(controller.signal),
      ]);

      if (!controller.signal.aborted) {
        setListings(listingsRes.listings);
        setStats(statsRes);
      }
    } catch (err) {
      if (err.name === "AbortError") return;
      console.error("Failed to load data:", err);
      setError(err.message);
    } finally {
      if (refreshController.current === controller) {
        refreshController.current = null;
      }
      setLoading(false);
    }
  }, [sort, order, stageFilter, search]);

  const OFF_MARKET_STATUSES = ["gone", "Sold", "Pending"];

  function isOffMarket(listing) {
    return OFF_MARKET_STATUSES.includes(listing.api_status);
  }

  function hasPriceDropFlag(listing) {
    return listing.oldest_recent_price != null && listing.price < listing.oldest_recent_price;
  }

  let visibleListings = showOffMarket
    ? listings
    : listings.filter((l) => !isOffMarket(l));

  if (priceDropsOnly) {
    visibleListings = visibleListings.filter(hasPriceDropFlag);
  }

  if (typeFilter) {
    visibleListings = visibleListings.filter((l) => l.property_type === typeFilter);
  }

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    let lastHidden = 0;
    const STALE_THRESHOLD = 60_000;

    function handleVisibility() {
      if (document.hidden) {
        lastHidden = Date.now();
      } else if (Date.now() - lastHidden > STALE_THRESHOLD) {
        loadData();
      }
    }

    document.addEventListener("visibilitychange", handleVisibility);
    return () =>
      document.removeEventListener("visibilitychange", handleVisibility);
  }, [loadData]);

  function handleSort(newSort, newOrder) {
    setSort(newSort);
    setOrder(newOrder);
  }

  function handleSelect(listing) {
    setSelectedId(listing.id);
  }

  function handleExportCsv() {
    const headers = ["Address", "City", "Zip", "Price", "DOM", "Beds", "Baths", "Sqft", "Acres", "Type", "Stage", "Zillow URL"];
    const rows = visibleListings.map((l) => [
      l.address, l.city, l.zip, l.price ?? "", l.days_on_market ?? "",
      l.beds ?? "", l.baths ?? "", l.sqft ?? "", l.lot_acres ?? "",
      l.property_type ?? "", STAGE_MAP[l.stage]?.label || l.stage, l.listing_url ?? "",
    ]);
    const csv = [headers, ...rows]
      .map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `yosemite-listings-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="app">
      <TopBar
        stats={stats}
        stageFilter={stageFilter}
        onStageFilter={setStageFilter}
        search={search}
        onSearch={setSearch}
        sort={sort}
        order={order}
        onSort={handleSort}
        onAddClick={() => setShowAdd(true)}
        showOffMarket={showOffMarket}
        onToggleOffMarket={() => setShowOffMarket((v) => !v)}
        offMarketCount={listings.filter((l) => isOffMarket(l)).length}
        priceDropsOnly={priceDropsOnly}
        onTogglePriceDrops={() => setPriceDropsOnly((v) => !v)}
        onExportCsv={handleExportCsv}
        typeFilter={typeFilter}
        onTypeFilter={setTypeFilter}
        propertyTypes={[...new Set(listings.map((l) => l.property_type).filter(Boolean))].sort()}
        view={view}
        onViewChange={setView}
      />

      <div className="main-content">
        {loading ? (
          <div className="loading">Loading properties...</div>
        ) : error ? (
          <div className="error-state">
            <p>Failed to load: {error}</p>
            <button onClick={loadData}>Retry</button>
          </div>
        ) : listings.length === 0 ? (
          <div className="empty-state">
            No listings match your filters.
          </div>
        ) : view === "table" ? (
          <TableView
            listings={visibleListings}
            sort={sort}
            order={order}
            onSort={handleSort}
            onSelect={handleSelect}
            onUpdate={loadData}
          />
        ) : (
          <MapView
            listings={visibleListings}
            onSelect={handleSelect}
          />
        )}
      </div>

      {selectedId && (
        <DetailPanel
          listingId={selectedId}
          onClose={() => setSelectedId(null)}
          onUpdate={loadData}
        />
      )}

      {showAdd && (
        <AddForm onClose={() => setShowAdd(false)} onAdd={loadData} />
      )}
    </div>
  );
}
