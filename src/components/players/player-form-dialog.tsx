"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ImageUpload } from "@/components/common/image-upload";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Label, Switch } from "@/components/ui/primitives";
import { BATTING_STYLES, BOWLING_STYLES, PLAYING_ROLES, type BowlingStyle, type PlayingRole } from "@/lib/auction/types";
import { errorMessage } from "@/lib/api-client";

export interface PlayerFormValues {
  name: string;
  imageUrl: string | null;
  role: PlayingRole;
  bowlingStyle: BowlingStyle;
  battingStyle: string;
  category: string;
  basePrice: number;
  notes: string;
}

export interface CategoryOption {
  name: string;
  basePrice: number;
}

export function PlayerFormDialog({
  open,
  onOpenChange,
  initial,
  categories,
  title,
  onSubmit,
  showSaveToLibrary = false,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  initial?: Partial<PlayerFormValues>;
  categories: CategoryOption[];
  title: string;
  onSubmit: (values: PlayerFormValues, saveToLibrary: boolean) => Promise<void>;
  showSaveToLibrary?: boolean;
}) {
  const blank = (): PlayerFormValues => ({
    name: "",
    imageUrl: null,
    role: "Batsman",
    bowlingStyle: "N/A",
    battingStyle: "",
    category: categories[0]?.name ?? "",
    basePrice: categories[0]?.basePrice ?? 0,
    notes: "",
    ...initial,
  });
  const [v, setV] = useState<PlayerFormValues>(blank);
  const [price, setPrice] = useState(String(blank().basePrice));
  const [saveToLibrary, setSaveToLibrary] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      const b = blank();
      setV(b);
      setPrice(String(b.basePrice));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const set = <K extends keyof PlayerFormValues>(k: K, value: PlayerFormValues[K]) => setV((s) => ({ ...s, [k]: value }));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>Fields marked * are required.</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const basePrice = Number(price);
            if (!v.category) return toast.error("Create a category first");
            if (!Number.isFinite(basePrice) || basePrice < 0) return toast.error("Enter a valid base price");
            setSaving(true);
            try {
              await onSubmit({ ...v, basePrice: Math.round(basePrice) }, saveToLibrary);
              onOpenChange(false);
            } catch (err) {
              toast.error(errorMessage(err));
            } finally {
              setSaving(false);
            }
          }}
        >
          <ImageUpload value={v.imageUrl} onChange={(img) => set("imageUrl", img)} name={v.name} label="Player" />
          <Field label="Player name *">
            <Input required maxLength={80} value={v.name} onChange={(e) => set("name", e.target.value)} autoFocus />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Playing role *">
              <NativeSelect value={v.role} onChange={(e) => set("role", e.target.value as PlayingRole)}>
                {PLAYING_ROLES.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Bowling style">
              <NativeSelect value={v.bowlingStyle} onChange={(e) => set("bowlingStyle", e.target.value as BowlingStyle)}>
                {BOWLING_STYLES.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Batting style">
              <NativeSelect value={v.battingStyle} onChange={(e) => set("battingStyle", e.target.value)}>
                <option value="">—</option>
                {BATTING_STYLES.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </NativeSelect>
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Auction category *">
              <NativeSelect
                value={v.category}
                onChange={(e) => {
                  const cat = categories.find((c) => c.name === e.target.value);
                  set("category", e.target.value);
                  if (cat) setPrice(String(cat.basePrice));
                }}
              >
                {categories.length === 0 && <option value="">No categories</option>}
                {categories.map((c) => (
                  <option key={c.name}>{c.name}</option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Base price *" hint="Defaults to the category base price">
              <Input type="number" min={0} required value={price} onChange={(e) => setPrice(e.target.value)} />
            </Field>
          </div>
          <Field label="Notes">
            <Textarea maxLength={1000} value={v.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Form, availability, strengths…" />
          </Field>
          {showSaveToLibrary && (
            <div className="flex items-center gap-2">
              <Switch id="save-lib" checked={saveToLibrary} onCheckedChange={setSaveToLibrary} />
              <Label htmlFor="save-lib" className="font-medium">
                Also save to my player library
              </Label>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save player
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
