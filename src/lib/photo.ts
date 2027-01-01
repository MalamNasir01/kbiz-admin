import { apiClient, ensureCsrfCookie } from "../api/client";

const MAX_SIDE = 1600;

/**
 * Shrink a camera photo before sending it, to save mobile data.
 * If this browser cannot read the file, send it as it is and let the server decide.
 */
export async function shrinkPhoto(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const small = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.88),
    );
    return small ?? file;
  } catch {
    return file;
  }
}

/** The server's own explanation, when it gave one. */
export function photoError(error: unknown): string {
  const reasons = (error as { photo?: unknown } | undefined)?.photo;
  return Array.isArray(reasons) && typeof reasons[0] === "string"
    ? reasons[0]
    : "The photo could not be saved. Check the connection and try again.";
}

/** Send a photo for a product. Answers with what went wrong, or nothing when it is saved. */
export async function uploadPhoto(productId: string, file: File): Promise<string> {
  const form = new FormData();
  form.append("photo", await shrinkPhoto(file), "photo.jpg");
  await ensureCsrfCookie();
  const { error } = await apiClient.POST("/api/v1/products/{id}/photo/", {
    params: { path: { id: productId } },
    body: { photo: "" },
    bodySerializer: () => form,
  });
  return error ? photoError(error) : "";
}
