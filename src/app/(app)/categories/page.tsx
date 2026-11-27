"use client";

import { useState } from "react";
import { Pencil, Plus, Tags, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmDialog, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Card, EmptyState, ErrorState, Field, Skeleton, Table, TBody, TD, TH, THead, TR } from "@/components/ui/primitives";
import { useApi } from "@/hooks/use-api";
import { api, errorMessage } from "@/lib/api-client";
import type { CategoryDTO } from "@/lib/dto";
import { formatMoney } from "@/lib/utils";

type Draft = { id?: string; name: string; color: string; defaultBasePrice: string; defaultMaxBudget: string; order: string };
const empty = (order: number): Draft => ({ name: "", color: "#94a3b8", defaultBasePrice: "1000", defaultMaxBudget: "", order: String(order) });

export default function CategoriesPage() {
  const { data, error, loading, refetch } = useApi<{ items: CategoryDTO[] }>("/api/categories");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState<CategoryDTO | null>(null);
  const items = data?.items ?? [];

  async function save() {
    if (!draft) return;
    setSaving(true);
    try {
      const body = {
        name: draft.name,
        color: draft.color,
        defaultBasePrice: Number(draft.defaultBasePrice || 0),
        defaultMaxBudget: draft.defaultMaxBudget === "" ? null : Number(draft.defaultMaxBudget),
        order: Number(draft.order || 0),
      };
      if (draft.id) await api(`/api/categories/${draft.id}`, { method: "PUT", body });
      else await api("/api/categories", { body });
      toast.success(draft.id ? "Category updated" : "Category created");
      setDraft(null);
      await refetch();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Library"
        title="Categories"
        description="Your auction tiers. Defaults are copied into each new auction, where they can be changed."
        actions={
          <Button variant="accent" onClick={() => setDraft(empty(items.length))}>
            <Plus /> Add category
          </Button>
        }
      />

      {error ? (
        <ErrorState message={error} onRetry={() => refetch(false)} />
      ) : loading ? (
        <Skeleton className="h-64" />
      ) : items.length === 0 ? (
        <EmptyState icon={<Tags />} title="No categories" description="Create tiers like Platinum, Gold or Emerging." />
      ) : (
        <Card>
          <Table>
            <THead>
              <TR>
                <TH>Category</TH>
                <TH className="text-right">Default base price</TH>
                <TH className="text-right">Default team budget cap</TH>
                <TH className="text-right">Order</TH>
                <TH />
              </TR>
            </THead>
            <TBody>
              {items.map((c) => (
                <TR key={c.id}>
                  <TD>
                    <div className="flex items-center gap-2 font-semibold">
                      <span className="size-3 rounded-full" style={{ background: c.color }} />
                      {c.name}
                    </div>
                  </TD>
                  <TD className="text-right tabular">{formatMoney(c.defaultBasePrice)}</TD>
                  <TD className="text-right tabular">{c.defaultMaxBudget === null ? "No cap" : formatMoney(c.defaultMaxBudget)}</TD>
                  <TD className="text-right tabular">{c.order}</TD>
                  <TD className="w-24 text-right">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Edit ${c.name}`}
                      onClick={() =>
                        setDraft({
                          id: c.id,
                          name: c.name,
                          color: c.color,
                          defaultBasePrice: String(c.defaultBasePrice),
                          defaultMaxBudget: c.defaultMaxBudget === null ? "" : String(c.defaultMaxBudget),
                          order: String(c.order),
                        })
                      }
                    >
                      <Pencil />
                    </Button>
                    <Button variant="ghost" size="icon-sm" aria-label={`Delete ${c.name}`} onClick={() => setToDelete(c)}>
                      <Trash2 />
                    </Button>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
      )}

      <Dialog open={!!draft} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>{draft?.id ? "Edit category" : "New category"}</DialogTitle>
            <DialogDescription>Renaming updates players in your library. Past auctions keep their own copy.</DialogDescription>
          </DialogHeader>
          {draft && (
            <form
              className="grid gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                void save();
              }}
            >
              <div className="grid grid-cols-[1fr_auto] gap-3">
                <Field label="Name">
                  <Input required maxLength={40} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} autoFocus />
                </Field>
                <Field label="Colour">
                  <Input type="color" className="w-14 p-1" value={draft.color} onChange={(e) => setDraft({ ...draft, color: e.target.value })} />
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Default base price">
                  <Input type="number" min={0} required value={draft.defaultBasePrice} onChange={(e) => setDraft({ ...draft, defaultBasePrice: e.target.value })} />
                </Field>
                <Field label="Team budget cap" hint="Blank = no cap">
                  <Input type="number" min={0} value={draft.defaultMaxBudget} onChange={(e) => setDraft({ ...draft, defaultMaxBudget: e.target.value })} />
                </Field>
              </div>
              <Field label="Display order">
                <Input type="number" min={0} value={draft.order} onChange={(e) => setDraft({ ...draft, order: e.target.value })} />
              </Field>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setDraft(null)}>
                  Cancel
                </Button>
                <Button type="submit" loading={saving}>
                  Save
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={`Delete "${toDelete?.name}"?`}
        description="Categories in use by players cannot be deleted."
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          try {
            await api(`/api/categories/${toDelete!.id}`, { method: "DELETE" });
            toast.success("Category deleted");
            await refetch();
          } catch (err) {
            toast.error(errorMessage(err));
          }
        }}
      />
    </>
  );
}
