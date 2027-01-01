import { useState, type FormEvent } from "react";
import { apiClient, ensureCsrfCookie } from "../api/client";
import { errorText, type Category, type Product, type Size } from "../lib/shop";
import tbl from "../pages/AdminTables.module.css";
import { CategoryPicker } from "./CategoryPicker";
import { Modal } from "./Modal";
import { ProductPhoto } from "./ProductPhoto";
import {
  EMPTY_SIZE,
  newSizeBody,
  SizeFields,
  sizePrices,
  sizeProblem,
  type SizeDraft,
} from "./SizeFields";

interface Props {
  product: Product;
  categories: Category[];
  onClose: () => void;
  onChanged: () => Promise<void>;
  onSaved: (message: string) => Promise<void>;
}

const naira = (kobo: number | undefined) => (kobo ? String(kobo / 100) : "");

function toDraft(v: Size): SizeDraft & { selling: boolean } {
  const bulk = (v.wholesale_price_kobo ?? 0) !== (v.retail_price_kobo ?? 0);
  return {
    size: v.size_label ?? "",
    quantity: "",
    price: naira(v.retail_price_kobo),
    cost: naira(v.buying_cost_kobo),
    low: Number(v.low_stock_threshold) ? String(Number(v.low_stock_threshold)) : "",
    wholesale: bulk ? naira(v.wholesale_price_kobo) : "",
    wholesaleFrom: bulk ? String(Number(v.min_wholesale_qty)) : "",
    selling: v.is_active !== false,
  };
}

export function EditPaint({ product, categories, onClose, onChanged, onSaved }: Props) {
  const [name, setName] = useState(product.name);
  const [colour, setColour] = useState(product.colour ?? "");
  const [category, setCategory] = useState(product.category);
  const [description, setDescription] = useState(product.description ?? "");
  const [online, setOnline] = useState(Boolean(product.is_published_online));
  const [drafts, setDrafts] = useState(() =>
    Object.fromEntries(product.variants.map((v) => [v.id, toDraft(v)])),
  );
  const [adding, setAdding] = useState<SizeDraft | null>(null);
  const [photoMessage, setPhotoMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(selling: boolean) {
    const problem = [...Object.values(drafts), ...(adding ? [adding] : [])].map(sizeProblem).find(Boolean);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError("");
    try {
      await ensureCsrfCookie();
      const path = { params: { path: { id: product.id } } };
      const results = [
        await apiClient.PATCH("/api/v1/products/{id}/", {
          ...path,
          body: {
            name: name.trim(),
            colour: colour.trim(),
            category,
            description: description.trim(),
            is_published_online: online,
            is_active: selling,
          },
        }),
      ] as { error?: unknown }[];
      for (const v of product.variants) {
        const draft = drafts[v.id];
        // Only send what changed, so the activity list stays truthful
        if (!draft || JSON.stringify(draft) === JSON.stringify(toDraft(v))) continue;
        results.push(
          await apiClient.PATCH("/api/v1/variants/{id}/", {
            params: { path: { id: v.id } },
            body: { ...sizePrices(draft), is_active: draft.selling },
          }),
        );
      }
      if (adding) {
        const res = await apiClient.POST("/api/v1/products/{id}/sizes/", {
          ...path,
          body: newSizeBody(adding),
        });
        results.push(res);
        if (!res.error) setAdding(null); // So a second try cannot add it twice
      }
      const bad = results.find((r) => r.error);
      if (bad) {
        setError(errorText(bad.error, "Some changes could not be saved. Check them and try again."));
        await onChanged();
        return;
      }
      await onSaved(
        selling ? `${name.trim()} is saved.` : `${name.trim()} is no longer sold. Its past sales are kept.`,
      );
    } catch {
      setError("No connection. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  }

  const removed = product.is_active === false;

  return (
    <Modal title={`Edit ${product.name}`} onClose={onClose} wide>
      <form
        className={tbl.stack}
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          void save(!removed);
        }}
      >
        <ProductPhoto
          productId={product.id}
          name={product.name}
          imageUrl={product.image_url ?? ""}
          canManage
          onMessage={setPhotoMessage}
          onChanged={onChanged}
        />
        {photoMessage && (
          <p role="status" className={tbl.notice}>
            {photoMessage}
          </p>
        )}
        <div className={tbl.two}>
          <div className={tbl.field}>
            <label htmlFor="edit-name">Name</label>
            <input
              id="edit-name"
              required
              maxLength={180}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className={tbl.field}>
            <label htmlFor="edit-colour">Colour</label>
            <input
              id="edit-colour"
              maxLength={64}
              value={colour}
              onChange={(e) => setColour(e.target.value)}
            />
          </div>
          <CategoryPicker
            id="edit-category"
            unitId={product.business_unit}
            categories={categories}
            value={category}
            onChange={setCategory}
          />
        </div>

        {product.variants.map((v, i) => (
          <fieldset key={v.id} style={{ border: "1px solid var(--color-border)", borderRadius: 10 }}>
            <legend>{v.size_label || v.uom_code}</legend>
            <SizeFields
              id={`edit${i}`}
              existing
              value={drafts[v.id] ?? toDraft(v)}
              onChange={(next) =>
                setDrafts((prev) => ({
                  ...prev,
                  [v.id]: { ...next, selling: prev[v.id]?.selling ?? true },
                }))
              }
            />
            <label className={tbl.check} style={{ marginTop: "0.5rem" }}>
              <input
                type="checkbox"
                checked={drafts[v.id]?.selling ?? true}
                onChange={(e) =>
                  setDrafts((prev) => ({
                    ...prev,
                    [v.id]: { ...(prev[v.id] ?? toDraft(v)), selling: e.target.checked },
                  }))
                }
              />
              Sell this size
            </label>
          </fieldset>
        ))}
        {adding ? (
          <fieldset style={{ border: "1px solid var(--color-border)", borderRadius: 10 }}>
            <legend>New size</legend>
            <SizeFields id="editnew" value={adding} onChange={setAdding} />
          </fieldset>
        ) : (
          <button type="button" className={tbl.secondaryBtn} onClick={() => setAdding(EMPTY_SIZE)}>
            + Another size
          </button>
        )}

        <div className={tbl.field}>
          <label htmlFor="edit-description">About it</label>
          <textarea
            id="edit-description"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>
        <label className={tbl.check}>
          <input type="checkbox" checked={online} onChange={(e) => setOnline(e.target.checked)} />
          Show it on the website
        </label>

        {error && (
          <p role="alert" className={tbl.error}>
            {error}
          </p>
        )}
        <div className={tbl.footer}>
          <button
            type="button"
            className={tbl.secondaryBtn}
            disabled={busy}
            onClick={() => void save(removed)}
          >
            {removed ? "Sell it again" : "Stop selling it"}
          </button>
          <button type="submit" className={tbl.primaryBtn} disabled={busy}>
            {busy ? "Saving..." : "Save changes"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
