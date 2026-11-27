"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/app-shell";
import { BiddingSettingsEditor, CategoriesEditor, DEFAULT_SETTINGS } from "@/components/auctions/auction-config-editor";
import { LibraryPicker } from "@/components/auctions/library-picker";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, Field } from "@/components/ui/primitives";
import { useApi } from "@/hooks/use-api";
import { api, errorMessage } from "@/lib/api-client";
import type { AuctionCategoryConfig, AuctionSettings } from "@/lib/auction/types";
import type { AuctionDetailDTO, CategoryDTO, Paginated, PlayerDTO, TeamDTO } from "@/lib/dto";
import { cn } from "@/lib/utils";

const STEPS = ["General", "Rules & budget", "Categories", "Teams", "Players"] as const;

export default function NewAuctionPage() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [date, setDate] = useState("");
  const [description, setDescription] = useState("");
  const [settings, setSettings] = useState<AuctionSettings>(DEFAULT_SETTINGS);
  const [categories, setCategories] = useState<AuctionCategoryConfig[]>([]);
  const [teamIds, setTeamIds] = useState<Set<string>>(new Set());
  const [playerIds, setPlayerIds] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);

  const cats = useApi<{ items: CategoryDTO[] }>("/api/categories");
  const teams = useApi<{ items: TeamDTO[] }>("/api/teams");
  const players = useApi<Paginated<PlayerDTO>>("/api/players?pageSize=2000&sort=name");

  useEffect(() => {
    if (cats.data && categories.length === 0) {
      setCategories(
        cats.data.items.map((c, i) => ({
          name: c.name,
          basePrice: c.defaultBasePrice,
          maxBudgetPerTeam: c.defaultMaxBudget,
          maxPlayersPerTeam: null,
          color: c.color,
          order: i,
        })),
      );
    }
  }, [cats.data, categories.length]);

  const canNext = step !== 0 || name.trim().length > 0;

  async function create() {
    if (!name.trim()) {
      setStep(0);
      return toast.error("Give the auction a name");
    }
    if (categories.length === 0) {
      setStep(2);
      return toast.error("Add at least one category");
    }
    setSaving(true);
    try {
      const created = await api<AuctionDetailDTO>("/api/auctions", {
        body: {
          name,
          description,
          date: date || null,
          settings,
          categories: categories.map((c, i) => ({ ...c, order: i })),
          teamIds: [...teamIds],
          playerIds: [...playerIds],
        },
      });
      toast.success("Auction created as a draft");
      router.push(`/auctions/${created.id}`);
    } catch (err) {
      toast.error(errorMessage(err));
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader
        eyebrow={
          <Link href="/auctions" className="inline-flex items-center gap-1 hover:underline">
            <ArrowLeft className="size-3" /> Auctions
          </Link>
        }
        title="New auction"
        description="Everything here can be changed later on the auction's setup page."
      />

      <ol className="mb-6 flex flex-wrap gap-2">
        {STEPS.map((s, i) => (
          <li key={s}>
            <button
              type="button"
              onClick={() => (i === 0 || name.trim()) && setStep(i)}
              className={cn(
                "flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-semibold transition",
                i === step ? "border-accent bg-accent text-accent-foreground" : i < step ? "bg-card" : "bg-card text-muted-foreground",
              )}
            >
              <span className={cn("grid size-5 place-items-center rounded-full text-xs", i === step ? "bg-black/15" : "bg-muted")}>
                {i < step ? <Check className="size-3" /> : i + 1}
              </span>
              {s}
            </button>
          </li>
        ))}
      </ol>

      {step === 0 && (
        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle>General</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            <Field label="Auction name *">
              <Input required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. NayaPay Tech Cricket Tournament 2026" autoFocus />
            </Field>
            <Field label="Auction date">
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-48" />
            </Field>
            <Field label="Description">
              <Textarea maxLength={2000} value={description} onChange={(e) => setDescription(e.target.value)} />
            </Field>
          </CardContent>
        </Card>
      )}

      {step === 1 && <BiddingSettingsEditor value={settings} onChange={setSettings} />}

      {step === 2 && <CategoriesEditor value={categories} onChange={setCategories} currency={settings.currency} />}

      {step === 3 && (
        <Card>
          <CardHeader>
            <CardTitle>Participating teams</CardTitle>
            <CardDescription>
              Pick teams from your library ({teamIds.size} selected). You can also create auction-only teams later.{" "}
              <Link href="/teams" className="font-semibold underline">
                Manage library
              </Link>
            </CardDescription>
          </CardHeader>
          <CardContent>
            <LibraryPicker
              items={(teams.data?.items ?? []).map((t) => ({ id: t.id, name: t.name, subtitle: t.captainName ? `Captain: ${t.captainName}` : undefined, imageUrl: t.logoUrl, color: t.color }))}
              selected={teamIds}
              onChange={setTeamIds}
              emptyText="No teams in your library yet — you can add teams on the next screen."
            />
          </CardContent>
        </Card>
      )}

      {step === 4 && (
        <Card>
          <CardHeader>
            <CardTitle>Player pool</CardTitle>
            <CardDescription>Players get the auction category&apos;s base price. Categories missing from this auction are added automatically.</CardDescription>
          </CardHeader>
          <CardContent>
            <LibraryPicker
              items={(players.data?.items ?? []).map((p) => ({
                id: p.id,
                name: p.name,
                subtitle: `${p.role} · ${p.category}`,
                group: p.category,
                imageUrl: p.imageUrl,
                price: categories.find((c) => c.name === p.category)?.basePrice ?? p.basePrice,
              }))}
              selected={playerIds}
              onChange={setPlayerIds}
              emptyText="No players in your library yet."
            />
          </CardContent>
        </Card>
      )}

      <div className="mt-6 flex items-center justify-between">
        <Button variant="outline" disabled={step === 0} onClick={() => setStep((s) => s - 1)}>
          <ArrowLeft /> Back
        </Button>
        {step < STEPS.length - 1 ? (
          <div className="flex gap-2">
            <Button variant="ghost" onClick={create} loading={saving} disabled={!name.trim()}>
              Save draft now
            </Button>
            <Button disabled={!canNext} onClick={() => setStep((s) => s + 1)}>
              Next <ArrowRight />
            </Button>
          </div>
        ) : (
          <Button variant="accent" onClick={create} loading={saving}>
            <Check /> Create auction
          </Button>
        )}
      </div>
    </>
  );
}
