export const SEARCH_CONFIG = {
  areas: [
    { name: "Midpines", state: "CA", zip: "95345" },
    { name: "Mariposa", state: "CA", zip: "95338" },
    { name: "El Portal", state: "CA", zip: "95318" },
    { name: "Bootjack", state: "CA", zip: "95338" },
    { name: "Mount Bullion", state: "CA", zip: "95338" },
    { name: "Oakhurst", state: "CA", zip: "93644" },
    { name: "Ahwahnee", state: "CA", zip: "93601" },
    { name: "Fish Camp", state: "CA", zip: "93623" },
    { name: "Yosemite West", state: "CA", zip: "95389" },
    { name: "Big Oak Flat", state: "CA", zip: "95305" },
    { name: "Groveland", state: "CA", zip: "95321" },
    { name: "Bass Lake", state: "CA", zip: "93604" },
    { name: "Raymond", state: "CA", zip: "93669" },
    { name: "Coarsegold", state: "CA", zip: "93614" },
    { name: "North Fork", state: "CA", zip: "93643" },
  ],

  maxPrice: 1100000,
  propertyTypes: ["SingleFamily", "MultiFamily", "Land"],
  listingStatus: "For_Sale",
};

export function getUniqueZips() {
  return [...new Set(SEARCH_CONFIG.areas.map((a) => a.zip))];
}
