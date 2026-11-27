import { z } from "zod";

/** Strip control characters and collapse whitespace — basic input sanitization for free text. */
export function sanitizeText(value: string) {
  // eslint-disable-next-line no-control-regex
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
}

export const text = (max: number) =>
  z
    .string()
    .max(max * 2)
    .transform(sanitizeText)
    .pipe(z.string().max(max));

export const requiredText = (max: number, label = "Value") =>
  z
    .string({ message: `${label} is required` })
    .transform(sanitizeText)
    .pipe(z.string().min(1, `${label} is required`).max(max, `${label} is too long`));

export const money = z.coerce
  .number({ message: "Must be a number" })
  .int("Must be a whole number")
  .min(0, "Cannot be negative")
  .max(1_000_000_000, "Too large");

export const optionalMoney = z
  .union([money, z.null(), z.literal("")])
  .optional()
  .transform((v) => (v === "" || v === undefined ? null : v));

const MAX_IMAGE_CHARS = 400_000; // ~300KB encoded

/** Sentinel meaning "leave the stored image unchanged" (client echoed back a /api/media URL). */
export const KEEP_IMAGE = "__keep__";

/** Optional image: https URL, small inline data URL (client resizes before upload), or an echoed media URL. */
export const imageField = z
  .union([
    z.literal(""),
    z.null(),
    z
      .string()
      .max(MAX_IMAGE_CHARS, "Image too large (max ~300KB)")
      .refine(
        (v) =>
          /^https:\/\/[^\s]+$/i.test(v) ||
          /^\/api\/media\/[\w-]+\/[a-f0-9]{24}(\?v=\d+)?$/i.test(v) ||
          /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(v),
        "Must be an https URL or an uploaded image",
      ),
  ])
  .optional()
  .transform((v) => (!v ? null : v.startsWith("/api/media/") ? KEEP_IMAGE : v));

/**
 * Resolve KEEP_IMAGE sentinels before persisting.
 * mode "update": drop the key so the stored value is preserved; mode "create": store null.
 */
export function resolveImages<T extends Record<string, unknown>>(data: T, fields: (keyof T)[], mode: "create" | "update"): T {
  const out = { ...data };
  for (const f of fields) {
    if (out[f] === KEEP_IMAGE) {
      if (mode === "update") delete out[f];
      else (out as Record<keyof T, unknown>)[f] = null;
    }
  }
  return out;
}

export const objectId = z.string().regex(/^[a-f0-9]{24}$/i, "Invalid id");

export const hexColor = z
  .string()
  .regex(/^#[0-9a-f]{6}$/i, "Invalid colour")
  .optional()
  .default("#94a3b8");
