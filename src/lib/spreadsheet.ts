"use client";

import { BOWLING_STYLES, PLAYING_ROLES, type BowlingStyle, type PlayingRole } from "./auction/types";

export type Row = Record<string, string | number | null | undefined>;

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadCsv(rows: Row[], filename: string) {
  const Papa = (await import("papaparse")).default;
  const csv = Papa.unparse(rows);
  triggerDownload(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }), filename);
}

export async function downloadXlsx(sheets: { name: string; rows: Row[] }[], filename: string) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "Cricket Auction";
  for (const sheet of sheets) {
    const ws = wb.addWorksheet(sheet.name.slice(0, 31));
    const headers = sheet.rows.length ? Object.keys(sheet.rows[0]) : [];
    ws.columns = headers.map((h) => ({ header: h, key: h, width: Math.max(12, h.length + 4) }));
    sheet.rows.forEach((r) => ws.addRow(r));
    ws.getRow(1).font = { bold: true };
    ws.views = [{ state: "frozen", ySplit: 1 }];
  }
  const buf = await wb.xlsx.writeBuffer();
  triggerDownload(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), filename);
}

/** Parse a CSV or XLSX file into rows keyed by header. */
export async function parseSpreadsheet(file: File): Promise<Record<string, string>[]> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".csv") || file.type === "text/csv") {
    const Papa = (await import("papaparse")).default;
    const text = await file.text();
    const res = Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: true, transformHeader: (h) => h.trim() });
    return res.data;
  }
  if (name.endsWith(".xlsx")) {
    const ExcelJS = (await import("exceljs")).default;
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await file.arrayBuffer());
    const ws = wb.worksheets[0];
    if (!ws) return [];
    const headers: string[] = [];
    ws.getRow(1).eachCell((cell, col) => (headers[col] = String(cell.text ?? "").trim()));
    const rows: Record<string, string>[] = [];
    ws.eachRow((row, idx) => {
      if (idx === 1) return;
      const obj: Record<string, string> = {};
      row.eachCell((cell, col) => {
        if (headers[col]) obj[headers[col]] = String(cell.text ?? "").trim();
      });
      if (Object.values(obj).some(Boolean)) rows.push(obj);
    });
    return rows;
  }
  throw new Error("Unsupported file. Use .csv or .xlsx");
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");

function pick(row: Record<string, string>, ...keys: string[]) {
  const wanted = keys.map(norm);
  for (const [k, v] of Object.entries(row)) if (wanted.includes(norm(k))) return (v ?? "").toString().trim();
  return "";
}

export function normalizeRole(v: string): PlayingRole | null {
  const n = norm(v);
  if (!n) return null;
  if (n.startsWith("bat")) return "Batsman";
  if (n.startsWith("bowl")) return "Bowler";
  if (n.includes("all")) return "All-Rounder";
  if (n.includes("keep") || n === "wk") return "Wicketkeeper";
  return PLAYING_ROLES.find((r) => norm(r) === n) ?? null;
}

export function normalizeBowling(v: string): BowlingStyle {
  const n = norm(v);
  if (n.startsWith("fast") || n.includes("pace")) return "Fast";
  if (n.startsWith("med")) return "Medium";
  if (n.includes("spin") || n.includes("off") || n.includes("leg")) return "Spin";
  return BOWLING_STYLES.find((b) => norm(b) === n) ?? "N/A";
}

export interface ImportedPlayer {
  name: string;
  role: PlayingRole;
  bowlingStyle: BowlingStyle;
  battingStyle: string;
  category: string;
  basePrice: number;
  notes: string;
}

/** Map loosely-formatted spreadsheet rows to player inputs, collecting per-row errors. */
export function mapPlayerRows(rows: Record<string, string>[], fallbackCategory: string, priceFor: (category: string) => number) {
  const players: ImportedPlayer[] = [];
  const errors: string[] = [];
  rows.forEach((row, i) => {
    const line = i + 2;
    const name = pick(row, "name", "player", "playername");
    if (!name) return errors.push(`Row ${line}: missing name`);
    const role = normalizeRole(pick(row, "role", "playingrole"));
    if (!role) return errors.push(`Row ${line} (${name}): unknown role`);
    const category = pick(row, "category", "auctioncategory", "tier") || fallbackCategory;
    const priceRaw = pick(row, "baseprice", "price", "base");
    const basePrice = priceRaw ? Number(priceRaw.replace(/[^\d.]/g, "")) : priceFor(category);
    if (!Number.isFinite(basePrice) || basePrice < 0) return errors.push(`Row ${line} (${name}): invalid base price`);
    players.push({
      name: name.slice(0, 80),
      role,
      bowlingStyle: normalizeBowling(pick(row, "bowlingstyle", "bowling")),
      battingStyle: pick(row, "battingstyle", "batting").slice(0, 40),
      category: category.slice(0, 40),
      basePrice: Math.round(basePrice),
      notes: pick(row, "notes", "note", "comments").slice(0, 1000),
    });
  });
  return { players, errors };
}
