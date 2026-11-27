"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Label, Switch } from "@/components/ui/primitives";
import { api, errorMessage } from "@/lib/api-client";
import type { AuctionDetailDTO } from "@/lib/dto";

/** "Reuse auction" — always creates a NEW auction; the original is never modified. */
export function ReuseAuctionDialog({
  auction,
  open,
  onOpenChange,
}: {
  auction: { id: string; name: string } | null;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [includeTeams, setIncludeTeams] = useState(true);
  const [includePlayers, setIncludePlayers] = useState(true);
  const [carryOverSquads, setCarryOverSquads] = useState(false);
  const [refreshFromLibrary, setRefreshFromLibrary] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open && auction) {
      setName(`${auction.name} — ${new Date().getFullYear() + (new Date().getMonth() > 9 ? 1 : 0)}`.slice(0, 120));
      setIncludeTeams(true);
      setIncludePlayers(true);
      setCarryOverSquads(false);
      setRefreshFromLibrary(false);
    }
  }, [open, auction]);

  const options = [
    { id: "teams", label: "Reuse the same teams", hint: "New captain PINs are generated.", value: includeTeams, set: setIncludeTeams },
    { id: "players", label: "Reuse the player list", hint: "All players return to the pool.", value: includePlayers, set: setIncludePlayers },
    {
      id: "carry",
      label: "Retain previous squads",
      hint: "Players stay with their team as retentions at their last price.",
      value: carryOverSquads,
      set: setCarryOverSquads,
      disabled: !includeTeams || !includePlayers,
    },
    { id: "refresh", label: "Refresh details from library", hint: "Pick up edited names, photos and captains.", value: refreshFromLibrary, set: setRefreshFromLibrary },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create new auction from this</DialogTitle>
          <DialogDescription>
            Copies categories, base prices, budgets and rules into a new draft. <b>{auction?.name}</b> and its history stay untouched.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!auction) return;
            setBusy(true);
            try {
              const created = await api<AuctionDetailDTO>(`/api/auctions/${auction.id}/duplicate`, {
                body: { name, includeTeams, includePlayers, carryOverSquads: carryOverSquads && includeTeams && includePlayers, refreshFromLibrary },
              });
              toast.success("New auction created");
              onOpenChange(false);
              router.push(`/auctions/${created.id}`);
            } catch (err) {
              toast.error(errorMessage(err));
            } finally {
              setBusy(false);
            }
          }}
        >
          <Field label="New auction name">
            <Input required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <div className="grid gap-3">
            {options.map((o) => (
              <div key={o.id} className="flex items-start gap-3">
                <Switch id={o.id} checked={o.value && !o.disabled} disabled={o.disabled} onCheckedChange={o.set} />
                <div>
                  <Label htmlFor={o.id}>{o.label}</Label>
                  <p className="text-xs text-muted-foreground">{o.hint}</p>
                </div>
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="accent" loading={busy}>
              Create auction
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function RenameAuctionDialog({
  auction,
  open,
  onOpenChange,
  onDone,
}: {
  auction: { id: string; name: string } | null;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onDone: () => void;
}) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open && auction) setName(auction.name);
  }, [open, auction]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Rename auction</DialogTitle>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!auction) return;
            setBusy(true);
            try {
              await api(`/api/auctions/${auction.id}`, { method: "PATCH", body: { name } });
              toast.success("Renamed");
              onOpenChange(false);
              onDone();
            } catch (err) {
              toast.error(errorMessage(err));
            } finally {
              setBusy(false);
            }
          }}
        >
          <Input required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={busy}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
