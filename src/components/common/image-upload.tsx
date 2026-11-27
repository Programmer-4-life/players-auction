"use client";

import { useRef, useState } from "react";
import { ImagePlus, Link2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar } from "./avatar";

const MAX_SIDE = 320;

/** Resize an image file client-side to a small JPEG/PNG data URL (keeps DB documents small). */
async function resizeToDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const type = file.type === "image/png" ? "image/png" : "image/jpeg";
  let url = canvas.toDataURL(type, 0.85);
  if (url.length > 380_000) url = canvas.toDataURL("image/jpeg", 0.7);
  return url;
}

export function ImageUpload({
  value,
  onChange,
  name,
  label = "Image",
}: {
  value: string | null;
  onChange: (v: string | null) => void;
  name: string;
  label?: string;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [urlMode, setUrlMode] = useState(false);
  const [url, setUrl] = useState("");

  return (
    <div className="flex items-center gap-3">
      <Avatar src={value} name={name || label} className="size-14" rounded="lg" />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        {urlMode ? (
          <div className="flex gap-2">
            <Input placeholder="https://…" value={url} onChange={(e) => setUrl(e.target.value)} />
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => {
                if (!/^https:\/\/\S+$/i.test(url)) return toast.error("Enter a valid https:// image URL");
                onChange(url);
                setUrlMode(false);
              }}
            >
              Use
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => fileRef.current?.click()}>
              <ImagePlus /> Upload
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setUrlMode(true)}>
              <Link2 /> URL
            </Button>
            {value && (
              <Button type="button" size="sm" variant="ghost" onClick={() => onChange(null)}>
                <Trash2 /> Remove
              </Button>
            )}
          </div>
        )}
        <p className="text-xs text-muted-foreground">Optional · resized to {MAX_SIDE}px</p>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          if (file.size > 10 * 1024 * 1024) return toast.error("Image must be under 10 MB");
          try {
            onChange(await resizeToDataUrl(file));
          } catch {
            toast.error("Could not read that image");
          }
        }}
      />
    </div>
  );
}
