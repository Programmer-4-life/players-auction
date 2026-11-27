"use client";

import { useState } from "react";
import { Download, FileSpreadsheet, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api, errorMessage } from "@/lib/api-client";
import type { CategoryDTO } from "@/lib/dto";
import { downloadCsv, mapPlayerRows, parseSpreadsheet, type ImportedPlayer } from "@/lib/spreadsheet";

export function ImportPlayersDialog({
  open,
  onOpenChange,
  categories,
  onImported,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  categories: CategoryDTO[];
  onImported: () => void;
}) {
  const [players, setPlayers] = useState<ImportedPlayer[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [fileName, setFileName] = useState("");
  const [busy, setBusy] = useState(false);

  const known = new Set(categories.map((c) => c.name.toLowerCase()));
  const newCategories = [...new Set(players.map((p) => p.category))].filter((c) => !known.has(c.toLowerCase()));

  function reset() {
    setPlayers([]);
    setErrors([]);
    setFileName("");
  }

  async function onFile(file: File) {
    try {
      const rows = await parseSpreadsheet(file);
      const fallback = categories[0]?.name ?? "Emerging";
      const res = mapPlayerRows(rows, fallback, (cat) => categories.find((c) => c.name.toLowerCase() === cat.toLowerCase())?.defaultBasePrice ?? 0);
      // Normalise category casing to existing categories.
      res.players.forEach((p) => {
        const match = categories.find((c) => c.name.toLowerCase() === p.category.toLowerCase());
        if (match) p.category = match.name;
      });
      setPlayers(res.players);
      setErrors(res.errors);
      setFileName(file.name);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  async function doImport() {
    setBusy(true);
    try {
      for (const name of newCategories) {
        await api("/api/categories", { body: { name, defaultBasePrice: players.find((p) => p.category === name)?.basePrice ?? 0 } });
      }
      for (let i = 0; i < players.length; i += 500) {
        await api("/api/players/import", { body: { players: players.slice(i, i + 500) } });
      }
      toast.success(`Imported ${players.length} players`);
      reset();
      onOpenChange(false);
      onImported();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) reset();
        onOpenChange(o);
      }}
    >
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>Import players</DialogTitle>
          <DialogDescription>
            Upload a .csv or .xlsx with columns: <b>name</b>, <b>role</b>, bowlingStyle, battingStyle, category, basePrice, notes.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-input bg-card px-4 py-2 text-sm font-semibold hover:bg-muted">
            <Upload className="size-4" /> Choose file
            <input
              type="file"
              accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) void onFile(f);
              }}
            />
          </label>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() =>
              downloadCsv(
                [
                  { name: "Babar Khan", role: "Batsman", bowlingStyle: "N/A", battingStyle: "Right-hand", category: "Platinum", basePrice: 12000, notes: "" },
                  { name: "Shaheen Ali", role: "Bowler", bowlingStyle: "Fast", battingStyle: "Left-hand", category: "Gold", basePrice: 8000, notes: "" },
                ],
                "players-template.csv",
              )
            }
          >
            <Download /> Template
          </Button>
          {fileName && (
            <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <FileSpreadsheet className="size-4" /> {fileName}
            </span>
          )}
        </div>

        {(players.length > 0 || errors.length > 0) && (
          <div className="space-y-3">
            <p className="text-sm">
              <b>{players.length}</b> players ready{errors.length ? `, ${errors.length} rows skipped` : ""}.
            </p>
            {newCategories.length > 0 && (
              <p className="rounded-md bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-200">
                New categories will be created: {newCategories.join(", ")}
              </p>
            )}
            {players.length > 0 && (
              <div className="max-h-56 overflow-auto rounded-md border text-sm">
                <table className="w-full">
                  <tbody>
                    {players.slice(0, 50).map((p, i) => (
                      <tr key={i} className="border-b last:border-0">
                        <td className="px-3 py-1.5 font-medium">{p.name}</td>
                        <td className="px-3 py-1.5 text-muted-foreground">{p.role}</td>
                        <td className="px-3 py-1.5 text-muted-foreground">{p.category}</td>
                        <td className="px-3 py-1.5 text-right tabular">{p.basePrice.toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {players.length > 50 && <p className="px-3 py-2 text-xs text-muted-foreground">…and {players.length - 50} more</p>}
              </div>
            )}
            {errors.length > 0 && (
              <ul className="max-h-28 overflow-auto rounded-md bg-destructive/5 px-3 py-2 text-xs text-destructive">
                {errors.slice(0, 30).map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={!players.length} loading={busy} onClick={doImport}>
            Import {players.length || ""} players
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
