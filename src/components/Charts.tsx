import { useState } from "react";
import { niceTicks, slices } from "../lib/chart";
import tbl from "../pages/AdminTables.module.css";
import styles from "./Charts.module.css";

export interface Column {
  key: string;
  label: string; // Under the column
  name: string; // In full, for the readout and the table
  value: number;
}

/** Upright bars over time. Amounts below zero hang under the line. */
export function ColumnChart({
  title,
  columns,
  format,
  formatAxis,
}: {
  title: string;
  columns: Column[];
  format: (value: number) => string;
  formatAxis: (value: number) => string;
}) {
  const [shown, setShown] = useState<string | null>(null);
  const ticks = niceTicks(
    Math.min(...columns.map((c) => c.value)),
    Math.max(...columns.map((c) => c.value)),
  );
  const low = ticks[0];
  const span = ticks[ticks.length - 1] - low || 1;
  const at = (value: number) => ((value - low) / span) * 100;
  const every = Math.ceil(columns.length / 12); // Labels would run into each other
  const index = columns.findIndex((c) => c.key === shown);
  const active = columns[index];

  return (
    <figure className={styles.figure}>
      <div className={styles.plot} role="img" aria-label={`${title}. The numbers are in the table below.`}>
        <div className={styles.axis} aria-hidden="true">
          {ticks.map((t) => (
            <span key={t} style={{ bottom: `${at(t)}%` }}>
              {formatAxis(t)}
            </span>
          ))}
        </div>
        <div className={styles.area} onPointerLeave={() => setShown(null)}>
          {ticks.map((t) => (
            <i key={t} className={t === 0 ? styles.zero : styles.grid} style={{ bottom: `${at(t)}%` }} />
          ))}
          {columns.map((c) => (
            <div
              key={c.key}
              className={styles.slot}
              data-active={c.key === shown || undefined}
              onPointerEnter={() => setShown(c.key)}
              onPointerDown={() => setShown(c.key)}
            >
              <b
                className={c.value < 0 ? styles.below : styles.column}
                style={{
                  bottom: `${at(Math.min(0, c.value))}%`,
                  height: `${(Math.abs(c.value) / span) * 100}%`,
                }}
              />
            </div>
          ))}
          {active && (
            <div
              className={styles.tip}
              style={
                index < columns.length / 2
                  ? { left: `${((index + 1) / columns.length) * 100}%` }
                  : { right: `${((columns.length - index) / columns.length) * 100}%` }
              }
            >
              <strong>{format(active.value)}</strong>
              <span>{active.name}</span>
            </div>
          )}
        </div>
      </div>
      <div className={styles.labels} aria-hidden="true">
        {columns.map((c, i) => (
          <span key={c.key} data-main={i % (every * 3) === 0 || undefined}>
            {i % every === 0 ? c.label : ""}
          </span>
        ))}
      </div>
      <details className={styles.numbers}>
        <summary>See the numbers</summary>
        <div className={tbl.tableWrap}>
          <table className={tbl.table}>
            <tbody>
              {columns.map((c) => (
                <tr key={c.key}>
                  <td>{c.name}</td>
                  <td className={tbl.num}>{format(c.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

export interface Part {
  name: string;
  value: number;
  colour: string;
}

function slicePath(start: number, end: number): string {
  const point = (turn: number) => {
    const angle = turn * 2 * Math.PI - Math.PI / 2;
    return `${50 + 50 * Math.cos(angle)} ${50 + 50 * Math.sin(angle)}`;
  };
  return `M50 50 L${point(start)} A50 50 0 ${end - start > 0.5 ? 1 : 0} 1 ${point(end)} Z`;
}

/** Shares of one whole. The key beside it gives every amount, so colour is never the only clue. */
export function PieChart({
  title,
  parts,
  format,
}: {
  title: string;
  parts: Part[];
  format: (value: number) => string;
}) {
  const real = parts.filter((p) => p.value > 0);
  const total = real.reduce((sum, p) => sum + p.value, 0);
  const cut = slices(real.map((p) => p.value));
  return (
    <div className={styles.pie}>
      <svg viewBox="0 0 100 100" role="img" aria-label={title}>
        {real.map((p, i) =>
          real.length === 1 ? (
            <circle key={p.name} cx="50" cy="50" r="50" fill={p.colour} />
          ) : (
            <path key={p.name} d={slicePath(cut[i].start, cut[i].end)} fill={p.colour}>
              <title>{`${p.name}: ${format(p.value)}`}</title>
            </path>
          ),
        )}
      </svg>
      <ul>
        {real.map((p) => (
          <li key={p.name}>
            <i style={{ background: p.colour }} />
            <span>
              {p.name}
              <small>{Math.round((p.value / total) * 100)}%</small>
            </span>
            <strong>{format(p.value)}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Names with a bar each, longest first. */
export function BarList({
  rows,
  format,
}: {
  rows: { key: string; name: string; note?: string; value: number }[];
  format: (value: number) => string;
}) {
  const most = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className={styles.bars}>
      {rows.map((r) => (
        <li key={r.key}>
          <span>
            {r.name}
            {r.note && <small>{r.note}</small>}
          </span>
          <strong>{format(r.value)}</strong>
          <i style={{ width: `${Math.max(0, (r.value / most) * 100)}%` }} />
        </li>
      ))}
    </ul>
  );
}
