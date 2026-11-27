"use client";

import { useEffect, useState } from "react";
import { Save } from "lucide-react";
import { toast } from "sonner";
import { BiddingSettingsEditor, CategoriesEditor } from "@/components/auctions/auction-config-editor";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle, Field, Label, Switch } from "@/components/ui/primitives";
import { api, errorMessage } from "@/lib/api-client";
import type { AuctionCategoryConfig, AuctionSettings } from "@/lib/auction/types";
import type { SetupTabProps } from "./types";

function SaveBar({ dirty, saving, onSave, onReset }: { dirty: boolean; saving: boolean; onSave: () => void; onReset: () => void }) {
  if (!dirty) return null;
  return (
    <div className="sticky bottom-4 z-20 mt-6 flex items-center justify-between gap-3 rounded-xl border bg-card/95 p-3 shadow-xl backdrop-blur">
      <span className="text-sm font-semibold">You have unsaved changes</span>
      <div className="flex gap-2">
        <Button variant="ghost" onClick={onReset}>
          Discard
        </Button>
        <Button variant="accent" loading={saving} onClick={onSave}>
          <Save /> Save changes
        </Button>
      </div>
    </div>
  );
}

export function SettingsTab({ bundle, reload }: SetupTabProps) {
  const { auction } = bundle;
  const init = () => ({
    name: auction.name,
    description: auction.description,
    date: auction.date ? auction.date.slice(0, 10) : "",
    settings: auction.settings,
  });
  const [v, setV] = useState(init);
  const [saving, setSaving] = useState(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => setV(init()), [auction.updatedAt]);
  const dirty = JSON.stringify(v) !== JSON.stringify(init());

  async function save() {
    setSaving(true);
    try {
      await api(`/api/auctions/${auction.id}`, {
        method: "PATCH",
        body: { name: v.name, description: v.description, date: v.date || null, settings: v.settings },
      });
      toast.success("Settings saved");
      await reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Card className="mb-6">
        <CardHeader>
          <CardTitle>General</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-[2fr_1fr]">
          <Field label="Auction name">
            <Input maxLength={120} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
          </Field>
          <Field label="Date">
            <Input type="date" value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} />
          </Field>
          <Field label="Description" className="md:col-span-2">
            <Textarea maxLength={2000} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} />
          </Field>
        </CardContent>
      </Card>
      <BiddingSettingsEditor value={v.settings} onChange={(settings: AuctionSettings) => setV({ ...v, settings })} />
      {auction.status !== "draft" && (
        <p className="mt-4 text-sm text-muted-foreground">Changes apply to the next bid. Changing the total budget here doesn&apos;t change existing team budgets — edit those on the Teams tab.</p>
      )}
      <SaveBar dirty={dirty} saving={saving} onSave={save} onReset={() => setV(init())} />
    </>
  );
}

export function CategoriesTab({ bundle, reload }: SetupTabProps) {
  const { auction, players } = bundle;
  const [cats, setCats] = useState<AuctionCategoryConfig[]>(auction.categories);
  const [applyPrices, setApplyPrices] = useState(true);
  const [saving, setSaving] = useState(false);
  useEffect(() => setCats(auction.categories), [auction.categories]);
  const dirty = JSON.stringify(cats) !== JSON.stringify(auction.categories);
  const used = [...new Set(players.map((p) => p.category))];

  async function save() {
    setSaving(true);
    try {
      await api(`/api/auctions/${auction.id}`, {
        method: "PATCH",
        body: { categories: cats.map((c, i) => ({ ...c, order: i })), applyBasePrices: applyPrices },
      });
      toast.success("Categories saved");
      await reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <CategoriesEditor value={cats} onChange={setCats} currency={auction.settings.currency} lockedNames={used} />
      <div className="mt-4 flex items-start gap-3">
        <Switch id="apply-prices" checked={applyPrices} onCheckedChange={setApplyPrices} />
        <div>
          <Label htmlFor="apply-prices">Apply base prices to players not yet sold</Label>
          <p className="text-xs text-muted-foreground">Turn off to keep per-player base prices you set manually.</p>
        </div>
      </div>
      <SaveBar dirty={dirty} saving={saving} onSave={save} onReset={() => setCats(auction.categories)} />
    </>
  );
}
