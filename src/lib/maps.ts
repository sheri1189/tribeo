/** Opens the device's maps app or browser; uses coordinates when the café has them. */
export const directionsUrl = (c: { name: string; address?: string | null; lat?: number | null; lng?: number | null }) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.lat != null && c.lng != null ? `${c.lat},${c.lng}` : `${c.name} ${c.address ?? ''}`.trim())}`;
