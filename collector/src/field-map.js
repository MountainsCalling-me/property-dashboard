export function normalizeZillowListing(raw) {
  const info = raw.hdpData?.homeInfo || {};

  const lotAcres = parseLotAcres(info);

  return {
    id: String(raw.zpid),
    source: "zillow",
    address: raw.address || buildAddress(info),
    city: raw.addressCity || info.city || "",
    state: raw.addressState || info.state || "CA",
    zip: raw.addressZipcode || info.zipcode || "",
    price: raw.unformattedPrice || info.price || null,
    beds: raw.beds ?? info.bedrooms ?? null,
    baths: raw.baths ?? info.bathrooms ?? null,
    sqft: raw.area || info.livingArea || null,
    lot_sqft: lotAcres ? Math.round(lotAcres * 43560) : null,
    lot_acres: lotAcres,
    year_built: info.yearBuilt || null,
    property_type: mapPropertyType(info.homeType),
    listing_url: raw.detailUrl
      ? (raw.detailUrl.startsWith("http") ? raw.detailUrl : `https://www.zillow.com${raw.detailUrl}`)
      : null,
    image_url: raw.imgSrc || null,
    description: null,
    list_date: null,
    api_status: mapStatus(raw.rawHomeStatusCd || info.homeStatus),
    latitude: raw.latLong?.latitude || info.latitude || null,
    longitude: raw.latLong?.longitude || info.longitude || null,
    days_on_market: info.daysOnZillow ?? null,
  };
}

function buildAddress(info) {
  const parts = [info.streetAddress, info.city, info.state].filter(Boolean);
  if (info.zipcode) parts.push(info.zipcode);
  return parts.join(", ");
}

function parseLotAcres(info) {
  if (!info.lotAreaValue) return null;
  if (info.lotAreaUnit === "acres") return info.lotAreaValue;
  if (info.lotAreaUnit === "sqft") return info.lotAreaValue / 43560;
  return info.lotAreaValue;
}

function mapPropertyType(homeType) {
  const mapping = {
    SINGLE_FAMILY: "SingleFamily",
    MULTI_FAMILY: "MultiFamily",
    LOT: "Land",
    MANUFACTURED: "Manufactured",
    CONDO: "Condo",
    TOWNHOUSE: "Townhouse",
  };
  return mapping[homeType] || homeType || null;
}

function mapStatus(status) {
  const mapping = {
    ForSale: "For_Sale",
    FOR_SALE: "For_Sale",
    Pending: "Pending",
    PENDING: "Pending",
    Sold: "Sold",
    SOLD: "Sold",
  };
  return mapping[status] || status || "For_Sale";
}
