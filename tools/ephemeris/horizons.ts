// Requests to JPL Horizons, shared by the fixture scripts in this folder.
export const API = 'https://ssd.jpl.nasa.gov/api/horizons.api';

/** The text at a URL, retried with growing pauses. Throws after the fourth failure. */
export async function get(url: string): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(url);
    if (response.ok) return response.text();
    if (attempt === 3) throw new Error(`${response.status} for ${url}`);
    await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt));
  }
}

/** The rows of a Horizons table, as CSV lines. Throws with its answer if there is no table. */
export async function horizons(params: Record<string, string>): Promise<string[]> {
  const query = Object.entries({ format: 'text', OBJ_DATA: 'NO', CSV_FORMAT: 'YES', ...params })
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('&');
  const text = await get(`${API}?${query}`);
  const rows = /\$\$SOE\n([\s\S]*?)\n\$\$EOE/.exec(text)?.[1];
  if (rows === undefined) throw new Error(`no ephemeris in: ${text.slice(0, 2000)}`);
  return rows.split('\n');
}
