import type { components } from "../api/schema";

export type BusinessUnit = components["schemas"]["BusinessUnit"];
export type Category = components["schemas"]["Category"];
export type Size = components["schemas"]["ProductVariantNoCost"] & { buying_cost_kobo?: number };
export type Product = Omit<components["schemas"]["Product"], "variants"> & {
  readonly variants: Size[];
};

const MAIN_SHOP = "paint-shop";

/** Paint comes first: it is what opens unless another business was chosen in this visit. */
export function pickUnit(units: BusinessUnit[], remembered: string | null): string {
  const active = units.filter((u) => u.is_active !== false);
  const unit =
    active.find((u) => u.id === remembered) ??
    active.find((u) => u.slug === MAIN_SHOP) ??
    active[0];
  return unit?.id ?? "all";
}

export function isPaintShop(unit: BusinessUnit | undefined): boolean {
  return unit?.slug === MAIN_SHOP;
}

/** Read every page of a list. */
export async function loadEvery<T>(
  load: (page: number) => Promise<{ data?: { results: T[]; next?: string | null } }>,
): Promise<T[]> {
  const all: T[] = [];
  for (let page = 1; ; page += 1) {
    const { data } = await load(page);
    if (!data) throw new Error("The list could not be loaded");
    all.push(...data.results);
    if (!data.next) return all;
  }
}

/** Main categories, each followed by the ones inside it. */
export function categoryTree(categories: Category[]): { main: Category; subs: Category[] }[] {
  const byName = (a: Category, b: Category) => a.name.localeCompare(b.name);
  const ids = new Set(categories.map((c) => c.id));
  return categories
    .filter((c) => !c.parent || !ids.has(c.parent))
    .sort(byName)
    .map((main) => ({
      main,
      subs: categories.filter((c) => c.parent === main.id).sort(byName),
    }));
}

/** "Interior › Gloss" */
export function categoryPath(id: string, categories: Category[]): string {
  const own = categories.find((c) => c.id === id);
  const parent = categories.find((c) => c.id === own?.parent);
  return [parent?.name, own?.name].filter(Boolean).join(" › ");
}

/** "12" rather than "12.000" */
export function qty(value: string | number): string {
  return Number(value).toLocaleString("en-NG", { maximumFractionDigits: 3 });
}

/** The settings start out as "[PLACEHOLDER: ...]": customers must never see those. */
export function filledIn(text: string | null | undefined): string {
  return text && !text.trim().startsWith("[") ? text.trim() : "";
}

/** The first plain sentence in a server error, whatever shape it came in. */
export function errorText(error: unknown, fallback: string): string {
  if (typeof error === "string") return error.length < 200 ? error : fallback;
  if (Array.isArray(error) || (error && typeof error === "object")) {
    for (const value of Object.values(error)) {
      const found = errorText(value, "");
      if (found) return found;
    }
  }
  return fallback;
}
