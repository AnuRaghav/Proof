// Track B owns this file. Where a request is, from the words in it. Requests carry a place name
// ("Elmsford", "Hartsdale/Scarsdale area"), not coordinates, and there's no geocoding API, so this is
// a hand-made table of the towns and neighbourhoods near our shops and in NYC (centre points, approximate).

export type Point = { lat: number; lng: number };

const PLACES: [string, number, number][] = [
  // Westchester, near Sunshine Bagels (Ardsley)
  ["Ardsley", 41.0107, -73.8432], ["Elmsford", 41.0551, -73.8204], ["Dobbs Ferry", 41.0145, -73.8726],
  ["Hartsdale", 41.019, -73.7987], ["Scarsdale", 40.989, -73.8085], ["White Plains", 41.034, -73.7629],
  ["Yonkers", 40.9312, -73.8988], ["Tarrytown", 41.0762, -73.8587], ["Irvington", 41.039, -73.8682],
  ["Hastings-on-Hudson", 40.9945, -73.879], ["Hastings", 40.9945, -73.879], ["Greenburgh", 41.0329, -73.8418],
  ["Ossining", 41.1626, -73.8615], ["New Rochelle", 40.9115, -73.7824], ["Mount Vernon", 40.9126, -73.8371],
  ["Larchmont", 40.9279, -73.7518], ["Mamaroneck", 40.9487, -73.7326], ["Rye", 40.9807, -73.6837],
  ["Harrison", 40.969, -73.7126], ["Valhalla", 41.0748, -73.7751], ["Pleasantville", 41.1326, -73.7929],
  ["Chappaqua", 41.1595, -73.7648], ["Bronxville", 40.9381, -73.8321], ["Eastchester", 40.9584, -73.8085],
  ["Tuckahoe", 40.9504, -73.8273], ["Port Chester", 41.0018, -73.6657], ["Sleepy Hollow", 41.0857, -73.8585],
  ["Peekskill", 41.2901, -73.9204], ["Briarcliff Manor", 41.1457, -73.8237], ["Thornwood", 41.1234, -73.7793],
  ["Pelham Manor", 40.8954, -73.8071], ["Pelham", 40.9098, -73.8079], ["Purchase", 41.0407, -73.7146],
  ["Armonk", 41.1265, -73.714], ["Mount Kisco", 41.2043, -73.7271], ["Bedford", 41.2043, -73.6438],
  ["Croton-on-Hudson", 41.2084, -73.8912], ["Yorktown Heights", 41.2709, -73.7776], ["Katonah", 41.2587, -73.6854],
  ["Hawthorne", 41.1073, -73.7957], ["Somers", 41.3015, -73.7262], ["Rye Brook", 41.0193, -73.6835],
  ["Ardsley-on-Hudson", 41.0265, -73.8743], ["Mount Pleasant", 41.1112, -73.7793], ["Cortlandt", 41.2557, -73.8693],
  // New York City
  ["Midtown", 40.7549, -73.984], ["Financial District", 40.7075, -74.0113], ["FiDi", 40.7075, -74.0113],
  ["Upper East Side", 40.7736, -73.9566], ["UES", 40.7736, -73.9566], ["Upper West Side", 40.787, -73.9754], ["UWS", 40.787, -73.9754],
  ["East Harlem", 40.7957, -73.9389], ["Harlem", 40.8116, -73.9465], ["Washington Heights", 40.8417, -73.9394], ["Inwood", 40.8677, -73.9212],
  ["Chelsea", 40.7465, -74.0014], ["Greenwich Village", 40.7336, -74.0027], ["West Village", 40.7358, -74.0036],
  ["East Village", 40.7265, -73.9815], ["SoHo", 40.7233, -74.003], ["Tribeca", 40.7163, -74.0086],
  ["Lower East Side", 40.715, -73.9843], ["LES", 40.715, -73.9843], ["Union Square", 40.7359, -73.9911],
  ["Flatiron", 40.741, -73.9897], ["Murray Hill", 40.7479, -73.9757], ["Hell's Kitchen", 40.7638, -73.9918],
  ["Gramercy", 40.7368, -73.9845], ["Kips Bay", 40.7423, -73.9801], ["Chinatown", 40.7158, -73.997],
  ["Williamsburg", 40.7081, -73.9571], ["Greenpoint", 40.7305, -73.9515], ["Bushwick", 40.6944, -73.9213],
  ["Park Slope", 40.671, -73.9814], ["DUMBO", 40.7033, -73.9881], ["Brooklyn Heights", 40.696, -73.9933],
  ["Bed-Stuy", 40.6872, -73.9418], ["Bedford-Stuyvesant", 40.6872, -73.9418], ["Crown Heights", 40.6694, -73.9422],
  ["Bay Ridge", 40.6264, -74.0299], ["Fort Greene", 40.6892, -73.9742], ["Prospect Heights", 40.6775, -73.9692],
  ["Astoria", 40.7644, -73.9235], ["Long Island City", 40.7447, -73.9485], ["LIC", 40.7447, -73.9485],
  ["Flushing", 40.7675, -73.8331], ["Jackson Heights", 40.7557, -73.8831], ["Forest Hills", 40.7181, -73.8448],
  ["Sunnyside", 40.7433, -73.9196], ["Ridgewood", 40.7043, -73.9018], ["Riverdale", 40.9006, -73.9122],
  ["Manhattan", 40.7831, -73.9712], ["Brooklyn", 40.6782, -73.9442], ["Queens", 40.7282, -73.7949],
  ["Bronx", 40.8448, -73.8648], ["Staten Island", 40.5795, -74.1502],
  ["Jersey City", 40.7178, -74.0431], ["Hoboken", 40.744, -74.0324],
  ["New York City", 40.7549, -73.984], ["NYC", 40.7549, -73.984],
  // Event pages give street addresses ("837 Washington St, New York, NY"): the city suffix and a few more areas.
  ["New York, NY", 40.7549, -73.984], ["Meatpacking District", 40.7406, -74.008], ["Meatpacking", 40.7406, -74.008],
];

// Names that are also everyday words match only when capitalised ("rye bread" isn't Rye, NY).
const CASE_SENSITIVE = new Set(["Rye", "Harrison", "Chelsea", "Purchase", "Somers"]);

// Longest names first, so "East Harlem" wins over "Harlem" and "Hastings-on-Hudson" over "Hastings".
const LOOKUP = PLACES.map(([name, lat, lng]) => ({ name, at: { lat, lng }, re: new RegExp(`(^|[^\\w])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\w])`, CASE_SENSITIVE.has(name) || name === name.toUpperCase() ? "" : "i") })).sort(
  (a, b) => b.name.length - a.name.length,
);

/** The first known place named in the text, e.g. "Hartsdale/Scarsdale area" → Hartsdale. */
export function findPlace(text: string | undefined): { name: string; at: Point } | undefined {
  if (!text) return undefined;
  // Earliest mention in the text wins; among places at the same spot, the longest name.
  let best: { name: string; at: Point; index: number } | undefined;
  for (const p of LOOKUP) {
    const m = p.re.exec(text);
    if (m && (!best || m.index < best.index)) best = { name: p.name, at: p.at, index: m.index };
  }
  return best && { name: best.name, at: best.at };
}

/** Straight-line distance in miles. */
export function milesBetween(a: Point, b: Point): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 3958.8 * Math.asin(Math.sqrt(h));
}
