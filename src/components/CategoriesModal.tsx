import { useState, type FormEvent } from "react";
import { apiClient, ensureCsrfCookie } from "../api/client";
import { categoryTree, errorText, type Category, type Product } from "../lib/shop";
import tbl from "../pages/AdminTables.module.css";
import { createCategory } from "./CategoryPicker";
import { Modal } from "./Modal";

interface Props {
  unitId: string;
  categories: Category[];
  products: Product[];
  onClose: () => void;
  onChanged: () => Promise<void>;
}

export function CategoriesModal({ unitId, categories, products, onClose, onChanged }: Props) {
  const [name, setName] = useState("");
  const [parent, setParent] = useState("");
  const [error, setError] = useState("");
  const tree = categoryTree(categories);

  async function run(action: () => Promise<string>) {
    setError("");
    try {
      const problem = await action();
      if (problem) setError(problem);
      else await onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "That could not be saved. Try again.");
    }
  }

  function add(e: FormEvent) {
    e.preventDefault();
    void run(async () => {
      await createCategory(unitId, name.trim(), parent || null);
      setName("");
      return "";
    });
  }

  function rename(c: Category) {
    const next = window.prompt("New name for this category", c.name)?.trim();
    if (!next || next === c.name) return;
    void run(async () => {
      await ensureCsrfCookie();
      const { error: bad } = await apiClient.PATCH("/api/v1/categories/{id}/", {
        params: { path: { id: c.id } },
        body: { name: next },
      });
      return bad ? errorText(bad, "The name could not be changed.") : "";
    });
  }

  function remove(c: Category) {
    void run(async () => {
      await ensureCsrfCookie();
      const { error: bad } = await apiClient.DELETE("/api/v1/categories/{id}/", {
        params: { path: { id: c.id } },
      });
      return bad ? errorText(bad, "The category could not be removed.") : "";
    });
  }

  const row = (c: Category, inside: boolean, hasSubs: boolean) => {
    const used = products.filter((p) => p.category === c.id).length;
    return (
      <tr key={c.id}>
        <td style={inside ? { paddingLeft: "2rem" } : { fontWeight: 600 }}>{c.name}</td>
        <td className={tbl.muted}>{used === 0 ? "Empty" : `${used} in it`}</td>
        <td className={tbl.num}>
          <button
            type="button"
            className={tbl.secondaryBtn}
            aria-label={`Rename ${c.name}`}
            onClick={() => rename(c)}
          >
            Rename
          </button>{" "}
          {used === 0 && !hasSubs && (
            <button
              type="button"
              className={tbl.secondaryBtn}
              aria-label={`Remove ${c.name}`}
              onClick={() => remove(c)}
            >
              Remove
            </button>
          )}
        </td>
      </tr>
    );
  };

  return (
    <Modal title="Categories" onClose={onClose}>
      <form className={tbl.stack} onSubmit={add}>
        <div className={tbl.two}>
          <div className={tbl.field}>
            <label htmlFor="cat-name">New category</label>
            <input
              id="cat-name"
              required
              maxLength={120}
              placeholder="Such as Interior or Gloss"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className={tbl.field}>
            <label htmlFor="cat-parent">Put it inside</label>
            <select id="cat-parent" value={parent} onChange={(e) => setParent(e.target.value)}>
              <option value="">Nothing: a main category</option>
              {tree.map(({ main }) => (
                <option key={main.id} value={main.id}>
                  {main.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <button type="submit" className={tbl.primaryBtn}>
          Add category
        </button>
      </form>
      {error && (
        <p role="alert" className={tbl.error}>
          {error}
        </p>
      )}
      <div className={tbl.tableWrap} style={{ marginTop: "1rem" }}>
        <table className={tbl.table}>
          <tbody>
            {tree.flatMap(({ main, subs }) => [
              row(main, false, subs.length > 0),
              ...subs.map((s) => row(s, true, false)),
            ])}
          </tbody>
        </table>
      </div>
    </Modal>
  );
}
