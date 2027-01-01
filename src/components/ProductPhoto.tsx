import { useState, type ChangeEvent } from "react";
import { apiClient, ensureCsrfCookie } from "../api/client";
import { photoError, shrinkPhoto } from "../lib/photo";
import { ProductPicture } from "./ProductPicture";
import styles from "./ProductPhoto.module.css";

interface Props {
  productId: string;
  name: string;
  imageUrl: string;
  canManage: boolean;
  onMessage: (message: string) => void;
  onChanged: () => Promise<void>;
}

/** The product's picture, with controls to add, change or remove its photo. */
export function ProductPhoto({ productId, name, imageUrl, canManage, onMessage, onChanged }: Props) {
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<string>) {
    setBusy(true);
    onMessage("");
    try {
      await ensureCsrfCookie();
      onMessage(await action());
      await onChanged();
    } catch {
      onMessage(photoError(undefined));
    } finally {
      setBusy(false);
    }
  }

  function handlePick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // So picking the same file again still counts
    if (!file) return;
    void run(async () => {
      const form = new FormData();
      form.append("photo", await shrinkPhoto(file), "photo.jpg");
      const { error } = await apiClient.POST("/api/v1/products/{id}/photo/", {
        params: { path: { id: productId } },
        body: { photo: "" },
        bodySerializer: () => form,
      });
      return error ? photoError(error) : `Photo saved for ${name}. It is now on the website and POS.`;
    });
  }

  function handleRemove() {
    if (!window.confirm(`Remove the photo of ${name}? The drawing will show instead.`)) return;
    void run(async () => {
      const { error } = await apiClient.DELETE("/api/v1/products/{id}/photo/", {
        params: { path: { id: productId } },
      });
      return error ? "The photo could not be removed. Try again." : `Photo removed from ${name}.`;
    });
  }

  return (
    <div className={styles.photo}>
      <ProductPicture className={styles.picture} product={{ name, imageUrl }} />
      {canManage && (
        <div className={styles.actions}>
          <label className={styles.pick} data-busy={busy || undefined}>
            {busy ? "Saving..." : imageUrl ? "Change" : "Add photo"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              aria-label={`${imageUrl ? "Change" : "Add"} photo of ${name}`}
              disabled={busy}
              onChange={handlePick}
            />
          </label>
          {imageUrl && (
            <button
              type="button"
              className={styles.remove}
              aria-label={`Remove photo of ${name}`}
              disabled={busy}
              onClick={handleRemove}
            >
              Remove
            </button>
          )}
        </div>
      )}
    </div>
  );
}
