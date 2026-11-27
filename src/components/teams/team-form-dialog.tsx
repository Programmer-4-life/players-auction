"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ImageUpload } from "@/components/common/image-upload";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Label, Switch } from "@/components/ui/primitives";
import { errorMessage } from "@/lib/api-client";
import type { TeamCategoryBudget } from "@/lib/auction/types";
import { TEAM_COLORS } from "@/lib/utils";

export interface TeamFormValues {
  name: string;
  logoUrl: string | null;
  captainName: string;
  captainImageUrl: string | null;
  color: string;
  budget: number;
  maxSquadSize: number | null;
  categoryBudgets: TeamCategoryBudget[];
}

export function TeamFormDialog({
  open,
  onOpenChange,
  title,
  initial,
  categories,
  onSubmit,
  squadRequired = true,
  squadHint,
  showSaveToLibrary = false,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  initial?: Partial<TeamFormValues>;
  categories: string[];
  onSubmit: (v: TeamFormValues, saveToLibrary: boolean) => Promise<void>;
  /** Library teams need a squad size; auction teams may inherit the auction's. */
  squadRequired?: boolean;
  squadHint?: string;
  showSaveToLibrary?: boolean;
}) {
  const make = (): TeamFormValues => ({
    name: "",
    logoUrl: null,
    captainName: "",
    captainImageUrl: null,
    color: TEAM_COLORS[Math.floor(Math.random() * TEAM_COLORS.length)],
    budget: 100_000,
    maxSquadSize: squadRequired ? 11 : null,
    categoryBudgets: [],
    ...initial,
  });
  const [v, setV] = useState<TeamFormValues>(make);
  const [budget, setBudget] = useState("");
  const [squad, setSquad] = useState("");
  const [caps, setCaps] = useState<Record<string, string>>({});
  const [saveToLibrary, setSaveToLibrary] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const m = make();
    setV(m);
    setBudget(String(m.budget));
    setSquad(m.maxSquadSize === null ? "" : String(m.maxSquadSize));
    setCaps(Object.fromEntries(m.categoryBudgets.map((c) => [c.category, c.maxBudget === null ? "" : String(c.maxBudget)])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>Captain and logo are optional. Category caps limit how much this team may spend per tier.</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const b = Number(budget);
            const s = squad === "" ? null : Number(squad);
            if (!Number.isFinite(b) || b < 0) return toast.error("Enter a valid budget");
            if (squadRequired && (s === null || s < 1)) return toast.error("Enter the maximum squad size");
            const categoryBudgets = Object.entries(caps)
              .filter(([, val]) => val !== "")
              .map(([category, val]) => ({ category, maxBudget: Number(val) }));
            setSaving(true);
            try {
              await onSubmit({ ...v, budget: Math.round(b), maxSquadSize: s, categoryBudgets }, saveToLibrary);
              onOpenChange(false);
            } catch (err) {
              toast.error(errorMessage(err));
            } finally {
              setSaving(false);
            }
          }}
        >
          <div className="grid grid-cols-[1fr_auto] gap-3">
            <Field label="Team name *">
              <Input required maxLength={60} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} autoFocus />
            </Field>
            <Field label="Colour">
              <Input type="color" className="w-14 p-1" value={v.color} onChange={(e) => setV({ ...v, color: e.target.value })} />
            </Field>
          </div>
          <Field label="Team logo">
            <ImageUpload value={v.logoUrl} onChange={(img) => setV({ ...v, logoUrl: img })} name={v.name} label="Logo" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Captain name">
              <Input maxLength={80} value={v.captainName} onChange={(e) => setV({ ...v, captainName: e.target.value })} />
            </Field>
            <Field label="Captain photo">
              <ImageUpload value={v.captainImageUrl} onChange={(img) => setV({ ...v, captainImageUrl: img })} name={v.captainName} label="Captain" />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Budget *">
              <Input type="number" min={0} required value={budget} onChange={(e) => setBudget(e.target.value)} />
            </Field>
            <Field label={squadRequired ? "Max squad size *" : "Max squad size"} hint={squadHint}>
              <Input type="number" min={1} max={100} required={squadRequired} value={squad} onChange={(e) => setSquad(e.target.value)} />
            </Field>
          </div>
          {categories.length > 0 && (
            <div className="grid gap-2">
              <Label>Category spending caps (optional)</Label>
              <div className="grid gap-2 sm:grid-cols-2">
                {categories.map((c) => (
                  <div key={c} className="flex items-center gap-2">
                    <span className="w-24 shrink-0 truncate text-sm font-medium">{c}</span>
                    <Input
                      type="number"
                      min={0}
                      placeholder="Auction default"
                      value={caps[c] ?? ""}
                      onChange={(e) => setCaps((s) => ({ ...s, [c]: e.target.value }))}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
          {showSaveToLibrary && (
            <div className="flex items-center gap-2">
              <Switch id="team-lib" checked={saveToLibrary} onCheckedChange={setSaveToLibrary} />
              <Label htmlFor="team-lib" className="font-medium">
                Also save to my team library
              </Label>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save team
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
