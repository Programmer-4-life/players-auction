"use client";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { NumberInput } from "@/components/common/number-input";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, Field, Label, Switch } from "@/components/ui/primitives";
import type { AuctionCategoryConfig, AuctionSettings } from "@/lib/auction/types";
import { formatMoney } from "@/lib/utils";

export const DEFAULT_SETTINGS: AuctionSettings = {
  currency: "Rs.",
  totalBudget: 100_000,
  minSquadSize: 8,
  maxSquadSize: 11,
  defaultBasePrice: 1000,
  minIncrement: 1000,
  incrementRules: [],
  maxBid: null,
  timerSeconds: 20,
  enforceReserve: true,
  allowCaptainBidding: true,
  rules: "",
};

export function BiddingSettingsEditor({ value, onChange }: { value: AuctionSettings; onChange: (v: AuctionSettings) => void }) {
  const set = <K extends keyof AuctionSettings>(k: K, v: AuctionSettings[K]) => onChange({ ...value, [k]: v });
  const rules = value.incrementRules;

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Budget & squad</CardTitle>
          <CardDescription>Applied to every team unless overridden on the team.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Total team budget">
            <NumberInput value={value.totalBudget} onValueChange={(v) => set("totalBudget", v ?? 0)} />
          </Field>
          <Field label="Currency label">
            <Input maxLength={8} value={value.currency} onChange={(e) => set("currency", e.target.value)} />
          </Field>
          <Field label="Min squad size">
            <NumberInput value={value.minSquadSize} onValueChange={(v) => set("minSquadSize", v ?? 0)} max={100} />
          </Field>
          <Field label="Max squad size">
            <NumberInput value={value.maxSquadSize} min={1} max={100} onValueChange={(v) => set("maxSquadSize", v ?? 1)} />
          </Field>
          <div className="flex items-start gap-3 sm:col-span-2">
            <Switch id="reserve" checked={value.enforceReserve} onCheckedChange={(c) => set("enforceReserve", c)} />
            <div>
              <Label htmlFor="reserve">Protect the minimum squad</Label>
              <p className="text-xs text-muted-foreground">
                Reject bids that would leave a team unable to buy its remaining minimum players at the lowest base price.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Bidding</CardTitle>
          <CardDescription>Server-enforced on every bid.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Default base price">
            <NumberInput value={value.defaultBasePrice} onValueChange={(v) => set("defaultBasePrice", v ?? 0)} />
          </Field>
          <Field label="Minimum bid increment">
            <NumberInput value={value.minIncrement} min={1} onValueChange={(v) => set("minIncrement", Math.max(1, v ?? 1))} />
          </Field>
          <Field label="Countdown (seconds)" hint="Resets after every valid bid">
            <NumberInput value={value.timerSeconds} min={5} max={600} onValueChange={(v) => set("timerSeconds", v ?? 20)} />
          </Field>
          <Field label="Maximum bid" hint="Blank = no limit">
            <NumberInput value={value.maxBid} allowEmpty onValueChange={(v) => set("maxBid", v)} />
          </Field>
          <div className="flex items-start gap-3 sm:col-span-2">
            <Switch id="cap-bid" checked={value.allowCaptainBidding} onCheckedChange={(c) => set("allowCaptainBidding", c)} />
            <div>
              <Label htmlFor="cap-bid">Captains bid from their own devices</Label>
              <p className="text-xs text-muted-foreground">Turn off for organizer-only bidding (captains raise paddles, organizer clicks).</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Increment by price range</CardTitle>
          <CardDescription>Optional — e.g. +2,000 once the bid reaches 20,000.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3">
          {rules.length === 0 && <p className="text-sm text-muted-foreground">Using {formatMoney(value.minIncrement, value.currency)} at every price.</p>}
          {rules.map((r, i) => (
            <div key={i} className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">From</span>
              <NumberInput
                aria-label="From amount"
                value={r.fromAmount}
                onValueChange={(v) => set("incrementRules", rules.map((x, j) => (j === i ? { ...x, fromAmount: v ?? 0 } : x)))}
              />
              <span className="text-sm text-muted-foreground">+</span>
              <NumberInput
                aria-label="Increment"
                value={r.increment}
                min={1}
                onValueChange={(v) => set("incrementRules", rules.map((x, j) => (j === i ? { ...x, increment: Math.max(1, v ?? 1) } : x)))}
              />
              <Button variant="ghost" size="icon-sm" aria-label="Remove rule" onClick={() => set("incrementRules", rules.filter((_, j) => j !== i))}>
                <Trash2 />
              </Button>
            </div>
          ))}
          <Button
            variant="outline"
            size="sm"
            className="justify-self-start"
            onClick={() => {
              const last = rules[rules.length - 1];
              set("incrementRules", [...rules, { fromAmount: last ? last.fromAmount * 2 : 20_000, increment: (last?.increment ?? value.minIncrement) * 2 }]);
            }}
          >
            <Plus /> Add range
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Auction rules</CardTitle>
          <CardDescription>Shown to captains on their bidding screen.</CardDescription>
        </CardHeader>
        <CardContent>
          <Textarea
            rows={6}
            maxLength={5000}
            value={value.rules}
            onChange={(e) => set("rules", e.target.value)}
            placeholder={"e.g.\n• Each team must buy at least one wicketkeeper\n• Unsold players return in round 2"}
          />
        </CardContent>
      </Card>
    </div>
  );
}

export function CategoriesEditor({
  value,
  onChange,
  currency,
  lockedNames = [],
}: {
  value: AuctionCategoryConfig[];
  onChange: (v: AuctionCategoryConfig[]) => void;
  currency: string;
  /** Categories in use by auction players: cannot be renamed or removed. */
  lockedNames?: string[];
}) {
  const update = (i: number, patch: Partial<AuctionCategoryConfig>) => onChange(value.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const move = (i: number, dir: -1 | 1) => {
    const next = [...value];
    const j = i + dir;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next.map((c, k) => ({ ...c, order: k })));
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Categories</CardTitle>
        <CardDescription>
          Base price is where bidding opens. The budget cap and player cap apply <b>per team</b> (teams can override the budget cap).
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        <div className="hidden grid-cols-[2rem_1.6fr_1fr_1fr_0.8fr_auto] gap-2 px-1 text-xs font-bold uppercase tracking-wide text-muted-foreground md:grid">
          <span />
          <span>Category</span>
          <span>Base price ({currency})</span>
          <span>Team budget cap</span>
          <span>Max players</span>
          <span />
        </div>
        {value.map((c, i) => {
          const locked = lockedNames.includes(c.name);
          return (
            <div key={i} className="grid grid-cols-2 gap-2 rounded-lg border p-2 md:grid-cols-[2rem_1.6fr_1fr_1fr_0.8fr_auto] md:items-center md:border-0 md:p-0">
              <Input
                type="color"
                aria-label="Colour"
                className="h-9 w-8 p-0.5"
                value={c.color}
                onChange={(e) => update(i, { color: e.target.value })}
              />
              <Input
                aria-label="Category name"
                value={c.name}
                disabled={locked}
                title={locked ? "In use by players in this auction" : undefined}
                onChange={(e) => update(i, { name: e.target.value })}
              />
              <NumberInput aria-label="Base price" value={c.basePrice} onValueChange={(v) => update(i, { basePrice: v ?? 0 })} />
              <NumberInput aria-label="Budget cap" placeholder="No cap" allowEmpty value={c.maxBudgetPerTeam} onValueChange={(v) => update(i, { maxBudgetPerTeam: v })} />
              <NumberInput aria-label="Max players" placeholder="—" allowEmpty value={c.maxPlayersPerTeam} onValueChange={(v) => update(i, { maxPlayersPerTeam: v })} />
              <div className="flex justify-end">
                <Button variant="ghost" size="icon-sm" aria-label="Move up" onClick={() => move(i, -1)} disabled={i === 0}>
                  <ArrowUp />
                </Button>
                <Button variant="ghost" size="icon-sm" aria-label="Move down" onClick={() => move(i, 1)} disabled={i === value.length - 1}>
                  <ArrowDown />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Remove category"
                  disabled={locked}
                  onClick={() => onChange(value.filter((_, j) => j !== i).map((x, k) => ({ ...x, order: k })))}
                >
                  <Trash2 />
                </Button>
              </div>
            </div>
          );
        })}
        <Button
          variant="outline"
          size="sm"
          onClick={() => onChange([...value, { name: `Category ${value.length + 1}`, basePrice: 1000, maxBudgetPerTeam: null, maxPlayersPerTeam: null, color: "#94a3b8", order: value.length }])}
        >
          <Plus /> Add category
        </Button>
      </CardContent>
    </Card>
  );
}
