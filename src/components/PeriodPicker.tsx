import { moveDay, shopToday, startPeriod, type Period, type PeriodKind } from "../lib/period";
import tbl from "../pages/AdminTables.module.css";
import styles from "./PeriodPicker.module.css";

const KINDS: [PeriodKind, string][] = [
  ["today", "Today"],
  ["week", "This week"],
  ["month", "This month"],
  ["year", "This year"],
  ["day", "Pick a day"],
  ["dates", "Pick dates"],
];

export function PeriodPicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: Period;
  onChange: (period: Period) => void;
}) {
  const today = shopToday();
  const pickDay = (day: string) => day && onChange({ kind: "day", from: day, to: day });
  return (
    <div className={`${styles.picker} ${tbl.field}`}>
      <select
        aria-label={label}
        value={value.kind}
        onChange={(e) => onChange(startPeriod(e.target.value as PeriodKind))}
      >
        {KINDS.map(([kind, words]) => (
          <option key={kind} value={kind}>
            {words}
          </option>
        ))}
      </select>

      {value.kind === "day" && (
        <>
          <button
            type="button"
            className={tbl.secondaryBtn}
            aria-label="Day before"
            onClick={() => pickDay(moveDay(value.from, -1))}
          >
            ‹
          </button>
          <input
            type="date"
            aria-label="Day"
            value={value.from}
            max={today}
            onChange={(e) => pickDay(e.target.value)}
          />
          <button
            type="button"
            className={tbl.secondaryBtn}
            aria-label="Day after"
            disabled={value.from >= today}
            onClick={() => pickDay(moveDay(value.from, 1))}
          >
            ›
          </button>
        </>
      )}

      {value.kind === "dates" && (
        <>
          <input
            type="date"
            aria-label="First day"
            value={value.from}
            max={today}
            onChange={(e) => {
              const from = e.target.value;
              if (from) onChange({ ...value, from, to: value.to < from ? from : value.to });
            }}
          />
          <span>to</span>
          <input
            type="date"
            aria-label="Last day"
            value={value.to}
            max={today}
            onChange={(e) => {
              const to = e.target.value;
              if (to) onChange({ ...value, to, from: value.from > to ? to : value.from });
            }}
          />
        </>
      )}
    </div>
  );
}
