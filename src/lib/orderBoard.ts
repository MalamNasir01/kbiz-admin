import { apiClient } from "../api/client";
import type { components } from "../api/schema";

type Order = components["schemas"]["AdminOrder"];
type OrderStatus = components["schemas"]["OrderStatusEnum"];

/** Orders someone still has to act on: the board must show every one of them. */
const WAITING: OrderStatus[] = ["new", "confirmed", "packed", "out_for_delivery"];
/** Finished website orders: the newest few are enough. */
const FINISHED: OrderStatus[] = ["delivered", "cancelled"];

export const FINISHED_SHOWN = 25;
const PAGE_SIZE = 200;

export interface OrderBoard {
  results: Order[];
  /** How many orders each column has in total, including any not shown. */
  counts: Partial<Record<OrderStatus, number>>;
  /** The newest counter sales. They need no packing or delivery, so they have a list of their own. */
  counter: Order[];
}

async function loadColumn(status: OrderStatus, unitId: string, all: boolean) {
  const found: Order[] = [];
  for (let page = 1; ; page += 1) {
    const { data } = await apiClient.GET("/api/v1/orders/", {
      params: {
        query: {
          status,
          page,
          page_size: all ? PAGE_SIZE : FINISHED_SHOWN,
          ...(all ? {} : { channel: "website" as const }),
          ...(unitId === "all" ? {} : { business_unit: unitId }),
        },
      },
    });
    if (!data) throw new Error(`Could not load ${status} orders`);
    found.push(...data.results);
    if (!all || !data.next) return { status, orders: found, count: data.count };
  }
}

async function loadCounterSales(unitId: string): Promise<Order[]> {
  const { data } = await apiClient.GET("/api/v1/orders/", {
    params: {
      query: {
        channel: "pos",
        page: 1,
        page_size: FINISHED_SHOWN,
        ...(unitId === "all" ? {} : { business_unit: unitId }),
      },
    },
  });
  if (!data) throw new Error("Could not load counter sales");
  return data.results;
}

/** Each column loads on its own, so counter sales can never push out a waiting order. */
export async function loadOrderBoard(unitId: string): Promise<OrderBoard | undefined> {
  try {
    const [columns, counter] = await Promise.all([
      Promise.all([
        ...WAITING.map((status) => loadColumn(status, unitId, true)),
        ...FINISHED.map((status) => loadColumn(status, unitId, false)),
      ]),
      loadCounterSales(unitId),
    ]);
    const unique = new Map(columns.flatMap((c) => c.orders).map((o) => [o.id, o]));
    return {
      results: [...unique.values()],
      counter,
      counts: Object.fromEntries(columns.map((c) => [c.status, c.count])),
    };
  } catch {
    return undefined;
  }
}
