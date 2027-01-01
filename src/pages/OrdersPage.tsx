import { useCallback, useEffect, useState, type FormEvent } from "react";
import { apiClient, ensureCsrfCookie } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { EmptyState } from "../components/EmptyState";
import { OrderDetails } from "../components/OrderDetails";
import { formatNairaFromKobo } from "../lib/money";
import { loadOrderBoard, type OrderBoard } from "../lib/orderBoard";
import {
  itemsLine,
  NEXT_STEP,
  PAYMENT_WORDS,
  STATUS_WORDS,
  type Order,
  type OrderStatus,
} from "../lib/orderSteps";
import { errorText } from "../lib/shop";
import tbl from "./AdminTables.module.css";
import styles from "./OrdersPage.module.css";

type Tab = "todo" | OrderStatus | "counter";
const WAITING: OrderStatus[] = ["new", "confirmed", "packed", "out_for_delivery"];

export function OrdersPage() {
  const { selectedUnitId } = useAuth();
  const [board, setBoard] = useState<OrderBoard | null>(null);
  const [tab, setTab] = useState<Tab>("todo");
  const [search, setSearch] = useState("");
  const [found, setFound] = useState<{ words: string; orders: Order[] } | null>(null);
  const [openId, setOpenId] = useState("");
  const [message, setMessage] = useState("");
  const [busyId, setBusyId] = useState("");

  const find = useCallback(
    async (words: string) => {
      const { data } = await apiClient.GET("/api/v1/orders/", {
        params: { query: { business_unit: selectedUnitId, search: words, page_size: 50 } },
      });
      if (data) setFound({ words, orders: data.results });
      else setMessage("The search did not work. Try again.");
    },
    [selectedUnitId],
  );

  const load = useCallback(async () => {
    const data = await loadOrderBoard(selectedUnitId);
    if (data) setBoard(data);
    else setMessage("Orders could not be loaded. Check the connection and refresh the page.");
  }, [selectedUnitId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function reload() {
    await Promise.all([load(), found ? find(found.words) : null]);
  }

  async function move(order: Order, to: OrderStatus, backToStock = false, reason = "") {
    setBusyId(order.id);
    setMessage("");
    try {
      await ensureCsrfCookie();
      const { error } = await apiClient.POST("/api/v1/orders/{id}/transition/", {
        params: { path: { id: order.id } },
        body: { status: to, return_to_stock: backToStock, reason },
      });
      setMessage(
        error
          ? errorText(error, "That step could not be saved. Refresh the page and try again.")
          : `${order.order_number} is now: ${STATUS_WORDS[to].toLowerCase()}.`,
      );
      await reload();
    } catch {
      setMessage("No connection. Try again in a moment.");
    } finally {
      setBusyId("");
    }
  }

  function handleSearch(e: FormEvent) {
    e.preventDefault();
    const words = search.trim();
    if (words) void find(words);
    else setFound(null);
  }

  const all = board ? [...board.results, ...board.counter] : [];
  const opened = [...(found?.orders ?? []), ...all].find((o) => o.id === openId);
  const waiting = WAITING.reduce((sum, s) => sum + (board?.counts[s] ?? 0), 0);
  const tabs: [Tab, string, number | null][] = [
    ["todo", "To do", waiting],
    ...WAITING.map((s): [Tab, string, number | null] => [s, STATUS_WORDS[s], board?.counts[s] ?? 0]),
    ["delivered", "Delivered", null],
    ["cancelled", "Cancelled", null],
    ["counter", "Counter sales", null],
  ];

  let shown = all;
  if (found) shown = found.orders;
  else if (tab === "counter") shown = board?.counter ?? [];
  else if (tab === "todo") {
    // Oldest first: they have waited longest
    shown = (board?.results ?? [])
      .filter((o) => WAITING.includes(o.status))
      .sort((a, b) => a.created_at.localeCompare(b.created_at));
  } else shown = (board?.results ?? []).filter((o) => o.status === tab);

  return (
    <div>
      <div className={tbl.headerRow}>
        <h1>Orders</h1>
        <form className={styles.search} role="search" onSubmit={handleSearch}>
          <input
            type="search"
            aria-label="Find an order"
            placeholder="Order number, name or phone"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              if (!e.target.value) setFound(null);
            }}
          />
          <button type="submit" className={tbl.secondaryBtn}>
            Find
          </button>
        </form>
      </div>

      {message && (
        <p role="status" className={tbl.notice}>
          {message}
        </p>
      )}

      {found ? (
        <p>
          <strong>
            {found.orders.length} found for “{found.words}”
          </strong>{" "}
          <button
            type="button"
            className={tbl.secondaryBtn}
            onClick={() => {
              setFound(null);
              setSearch("");
            }}
          >
            Back to all orders
          </button>
        </p>
      ) : (
        <div className={styles.tabs}>
          {tabs.map(([key, label, count]) => (
            <button
              key={key}
              type="button"
              className={styles.tab}
              aria-pressed={tab === key}
              onClick={() => setTab(key)}
            >
              {label}
              {count !== null && <span>{count}</span>}
            </button>
          ))}
        </div>
      )}

      {!board && !message && <p className={tbl.muted}>Loading...</p>}
      {board && shown.length === 0 && (
        <EmptyState picture="/images/admin/empty-orders.svg">
          {found
            ? "No order matches that."
            : tab === "todo"
              ? "All done. New website orders will appear here."
              : "Nothing here at the moment."}
        </EmptyState>
      )}

      <ul className={styles.list}>
        {shown.map((o) => {
          const step = NEXT_STEP[o.status];
          return (
            <li key={o.id} className={styles.card}>
              <div className={styles.main}>
                <p className={styles.top}>
                  <strong>{o.customer_name || "Counter customer"}</strong>
                  <span className={styles[o.status]}>{STATUS_WORDS[o.status]}</span>
                  <span className={o.payment_status === "paid" ? tbl.badgeOk : tbl.badgeWarn}>
                    {PAYMENT_WORDS[o.payment_status]}
                  </span>
                </p>
                <p>{itemsLine(o)}</p>
                <p className={tbl.muted}>
                  {[
                    o.order_number,
                    [o.delivery_area, o.delivery_state].filter(Boolean).join(", "),
                    new Date(o.created_at).toLocaleString("en-NG", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    }),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <strong className={styles.total}>{formatNairaFromKobo(o.total_kobo)}</strong>
              <div className={styles.actions}>
                <button
                  type="button"
                  className={tbl.secondaryBtn}
                  aria-label={`Open ${o.order_number}`}
                  onClick={() => setOpenId(o.id)}
                >
                  Open
                </button>
                {step && (
                  <button
                    type="button"
                    className={tbl.primaryBtn}
                    disabled={busyId === o.id}
                    onClick={() => void move(o, step.to)}
                  >
                    {step.label}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {!found && ["delivered", "cancelled", "counter"].includes(tab) && shown.length >= 25 && (
        <p className={tbl.muted}>These are the newest {shown.length}. Use Find for older ones.</p>
      )}

      {opened && (
        <OrderDetails
          key={opened.id}
          order={opened}
          onClose={() => setOpenId("")}
          onChanged={reload}
          onMove={async (to, backToStock, reason) => {
            setOpenId("");
            await move(opened, to, backToStock, reason);
          }}
        />
      )}
    </div>
  );
}
