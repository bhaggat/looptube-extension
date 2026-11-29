/** Format seconds into m:ss or h:mm:ss, optionally preserving tenths when fractional. */
export function formatTime(seconds: number, showTenths = false): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const rounded = showTenths ? Math.round(seconds * 10) / 10 : Math.floor(seconds);
  const total = Math.floor(rounded);
  const tenths = showTenths ? Math.round((rounded - total) * 10) : 0;
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  const base = hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${mins}:${pad(secs)}`;
  return tenths > 0 ? `${base}.${tenths}` : base;
}

/** Parse m:ss or h:mm:ss or raw seconds into seconds, or null if invalid. */
export function parseTime(input: string): number | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const val = Number(trimmed);
    return Number.isFinite(val) && val >= 0 ? val : null;
  }
  const parts = trimmed.split(':');
  if (parts.length < 2 || parts.length > 3) return null;
  const nums = parts.map((p) => (/^\d+(\.\d+)?$/.test(p) ? Number(p) : Number.NaN));
  if (nums.some((n) => !Number.isFinite(n) || n < 0)) return null;
  if (parts.length === 2) {
    const [m, s] = nums;
    if (s >= 60) return null;
    return m * 60 + s;
  }
  const [h, m, s] = nums;
  if (m >= 60 || s >= 60) return null;
  return h * 3600 + m * 60 + s;
}

/** Clamp a numeric value between min and max. */
export function clamp(value: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.min(Math.max(value, min), max);
}
