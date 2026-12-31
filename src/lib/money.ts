export function formatNairaFromKobo(kobo: number): string {
  const isNeg = kobo < 0;
  const abs = Math.abs(Math.trunc(kobo));
  const naira = Math.floor(abs / 100);
  const rem = abs % 100;
  return `${isNeg ? "-" : ""}₦${naira.toLocaleString("en-NG")}.${String(rem).padStart(2, "0")}`;
}

export function nairaToKobo(raw: string): number {
  const cleaned = raw.replace(/[₦,\s]/g, "").trim();
  if (!cleaned) return 0;
  const match = /^(-?)(\d+)(?:\.(\d{1,2})\d*)?$/.exec(cleaned);
  if (!match) return 0;
  const sign = match[1] === "-" ? -1 : 1;
  const whole = Number.parseInt(match[2], 10);
  const frac = Number.parseInt((match[3] || "0").padEnd(2, "0"), 10);
  return sign * (whole * 100 + frac);
}
