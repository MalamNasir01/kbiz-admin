/** Round steps for the side of a chart. Always includes zero. */
export function niceTicks(low: number, high: number, wanted = 4): number[] {
  const min = Math.min(0, low);
  const max = Math.max(0, high);
  if (min === max) return [0];
  const rough = (max - min) / wanted;
  const size = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * size).find((s) => s >= rough) ?? rough;
  const ticks = [];
  for (let i = Math.floor(min / step); i <= Math.ceil(max / step); i += 1) ticks.push(i * step || 0);
  return ticks;
}

const short = new Intl.NumberFormat("en-NG", { notation: "compact", maximumFractionDigits: 1 });

/** "₦1.2M", for places too small for the full amount. */
export function shortNaira(kobo: number): string {
  return `${kobo < 0 ? "-" : ""}₦${short.format(Math.abs(kobo) / 100)}`;
}

export interface Slice {
  start: number; // Share of the whole turn, 0 to 1
  end: number;
}

export function slices(values: number[]): Slice[] {
  const total = values.reduce((sum, v) => sum + v, 0);
  let start = 0;
  return values.map((v) => {
    const end = total ? start + v / total : start;
    const slice = { start, end };
    start = end;
    return slice;
  });
}

/** Quiet hours at each end of the day are left out, but never hours with a sale in them. */
export function busyHours<T extends { start: string; orders_count: number; sales_kobo: number }>(
  points: T[],
): T[] {
  const used = points.map((p) => p.orders_count !== 0 || p.sales_kobo !== 0);
  const first = used.indexOf(true);
  const last = used.lastIndexOf(true);
  return points.filter(
    (_, hour) => hour >= Math.min(8, first < 0 ? 8 : first) && hour <= Math.max(18, last),
  );
}
