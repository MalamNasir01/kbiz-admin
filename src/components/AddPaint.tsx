import { useEffect, useMemo, useState, type FormEvent } from "react";
import { apiClient, ensureCsrfCookie } from "../api/client";
import { photoError, uploadPhoto } from "../lib/photo";
import { errorText, type Category } from "../lib/shop";
import tbl from "../pages/AdminTables.module.css";
import { CategoryPicker } from "./CategoryPicker";
import { Modal } from "./Modal";
import { EMPTY_SIZE, newSizeBody, SizeFields, sizeProblem, type SizeDraft } from "./SizeFields";

interface Props {
  word: string;
  unitId: string;
  categories: Category[];
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}

export function AddPaint({ word, unitId, categories, onClose, onSaved }: Props) {
  const [name, setName] = useState("");
  const [colour, setColour] = useState("");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [online, setOnline] = useState(true);
  const [photo, setPhoto] = useState<File | null>(null);
  const [sizes, setSizes] = useState<(SizeDraft & { key: number })[]>([{ ...EMPTY_SIZE, key: 0 }]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const preview = useMemo(() => (photo ? URL.createObjectURL(photo) : ""), [photo]);
  useEffect(() => () => URL.revokeObjectURL(preview), [preview]);

  async function save(e: FormEvent) {
    e.preventDefault();
    const names = sizes.map((s) => s.size.trim().toLowerCase());
    const problem =
      (!category && "Choose a category, or save your new one first.") ||
      sizes.map(sizeProblem).find(Boolean) ||
      (new Set(names).size < names.length && "Two sizes have the same name.");
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError("");
    try {
      await ensureCsrfCookie();
      const { data, error: bad } = await apiClient.POST("/api/v1/products/quick-add/", {
        body: {
          business_unit: unitId,
          category,
          name: name.trim(),
          colour: colour.trim(),
          description: description.trim(),
          is_published_online: online,
          uom_code: word === "paint" ? "tin" : "pcs",
          sizes: sizes.map(newSizeBody),
        },
      });
      if (!data) {
        setError(errorText(bad, `The ${word} could not be saved. Check the details and try again.`));
        return;
      }
      const where = online ? "on the POS and the website" : "on the POS";
      let message = `${data.name} is saved and now ${where}.`;
      if (photo) {
        const failed = await uploadPhoto(data.id, photo).catch(() => photoError(undefined));
        if (failed) message = `${data.name} is saved, but without its picture. ${failed}`;
      }
      await onSaved(message);
    } catch {
      setError("No connection. Nothing was lost: try again in a moment.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={`Add ${word}`} onClose={onClose} wide>
      <form className={tbl.stack} onSubmit={save}>
        <div className={tbl.two}>
          <div className={tbl.field}>
            <label htmlFor="add-name">Name</label>
            <input
              id="add-name"
              required
              maxLength={180}
              placeholder={word === "paint" ? "Such as Red Gloss" : ""}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className={tbl.field}>
            <label htmlFor="add-colour">Colour (optional)</label>
            <input
              id="add-colour"
              maxLength={64}
              placeholder="Such as Signal Red"
              value={colour}
              onChange={(e) => setColour(e.target.value)}
            />
          </div>
          <CategoryPicker
            id="add-category"
            unitId={unitId}
            categories={categories}
            value={category}
            onChange={setCategory}
          />
          <div className={tbl.field}>
            <label htmlFor="add-photo">Picture (optional)</label>
            <input
              id="add-photo"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => setPhoto(e.target.files?.[0] ?? null)}
            />
            {preview && (
              <img
                src={preview}
                alt="The picture you chose"
                style={{ width: 96, height: 96, objectFit: "cover", borderRadius: 10 }}
              />
            )}
          </div>
        </div>

        {sizes.map((s, i) => (
          <fieldset key={s.key} style={{ border: "1px solid var(--color-border)", borderRadius: 10 }}>
            <legend>{sizes.length > 1 ? `Size ${i + 1}` : "Size, quantity and price"}</legend>
            <SizeFields
              id={`size${i}`}
              value={s}
              onChange={(next) =>
                setSizes((prev) => prev.map((p) => (p.key === s.key ? { ...next, key: s.key } : p)))
              }
            />
            {sizes.length > 1 && (
              <button
                type="button"
                className={tbl.secondaryBtn}
                style={{ marginTop: "0.75rem" }}
                onClick={() => setSizes((prev) => prev.filter((p) => p.key !== s.key))}
              >
                Remove this size
              </button>
            )}
          </fieldset>
        ))}
        <button
          type="button"
          className={tbl.secondaryBtn}
          onClick={() =>
            setSizes((prev) => [...prev, { ...EMPTY_SIZE, key: Math.max(...prev.map((p) => p.key)) + 1 }])
          }
        >
          + Another size
        </button>

        <div className={tbl.field}>
          <label htmlFor="add-description">About it (optional)</label>
          <textarea
            id="add-description"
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
          <button type="button" className={tbl.secondaryBtn} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={tbl.primaryBtn} disabled={busy}>
            {busy ? "Saving..." : `Save ${word}`}
          </button>
        </div>
      </form>
    </Modal>
  );
}
