import { useState } from "react";
import { apiClient, ensureCsrfCookie } from "../api/client";
import { categoryTree, errorText, type Category } from "../lib/shop";
import tbl from "../pages/AdminTables.module.css";

const NEW = "new";

export async function createCategory(unitId: string, name: string, parent: string | null) {
  await ensureCsrfCookie();
  const { data, error } = await apiClient.POST("/api/v1/categories/", {
    body: { business_unit: unitId, name, parent },
  });
  if (!data) throw new Error(errorText(error, "The category could not be saved."));
  return data;
}

interface Props {
  id: string;
  unitId: string;
  categories: Category[];
  value: string;
  onChange: (id: string) => void;
}

/** Choose a category or one inside it, or make a new one without leaving the form. */
export function CategoryPicker({ id, unitId, categories, value, onChange }: Props) {
  const [added, setAdded] = useState<Category[]>([]);
  const [making, setMaking] = useState(categories.length === 0);
  const [name, setName] = useState("");
  const [parent, setParent] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const known = [...categories, ...added.filter((a) => !categories.some((c) => c.id === a.id))];
  const tree = categoryTree(known);

  async function save() {
    if (!name.trim()) return;
    setBusy(true);
    setError("");
    try {
      const made = await createCategory(unitId, name.trim(), parent || null);
      setAdded((prev) => [...prev, made]);
      onChange(made.id);
      setMaking(false);
      setName("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "The category could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={tbl.field}>
      <label htmlFor={making ? `${id}-name` : id}>Category</label>
      {making ? (
        <>
          <input
            id={`${id}-name`}
            placeholder="New category, such as Gloss"
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void save();
              }
            }}
          />
          {tree.length > 0 && (
            <select aria-label="Put it inside" value={parent} onChange={(e) => setParent(e.target.value)}>
              <option value="">A main category</option>
              {tree.map(({ main }) => (
                <option key={main.id} value={main.id}>
                  Inside {main.name}
                </option>
              ))}
            </select>
          )}
          <span style={{ display: "flex", gap: "0.5rem" }}>
            <button
              type="button"
              className={tbl.secondaryBtn}
              disabled={busy || !name.trim()}
              onClick={() => void save()}
            >
              Save category
            </button>
            {known.length > 0 && (
              <button type="button" className={tbl.secondaryBtn} onClick={() => setMaking(false)}>
                Cancel
              </button>
            )}
          </span>
          {error && (
            <p role="alert" className={tbl.error}>
              {error}
            </p>
          )}
        </>
      ) : (
        <select
          id={id}
          required
          value={value}
          onChange={(e) => (e.target.value === NEW ? setMaking(true) : onChange(e.target.value))}
        >
          <option value="">Choose...</option>
          {tree.flatMap(({ main, subs }) => [
            <option key={main.id} value={main.id}>
              {main.name}
            </option>,
            ...subs.map((s) => (
              <option key={s.id} value={s.id}>
                {main.name} › {s.name}
              </option>
            )),
          ])}
          <option value={NEW}>+ New category</option>
        </select>
      )}
    </div>
  );
}
