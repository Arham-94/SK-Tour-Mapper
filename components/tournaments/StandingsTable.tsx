"use client";

import React from "react";
import { Award } from "lucide-react";
import type { StandingRow } from "@/lib/types";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui";
import { cn, formatKdr } from "@/lib/utils";

export function StandingsTable({ rows }: { rows: StandingRow[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className="w-12">#</TableHead>
          <TableHead>Team / Seed</TableHead>
          <TableHead className="text-right">Avg KDR</TableHead>
          <TableHead className="text-right">P</TableHead>
          <TableHead className="text-right">W</TableHead>
          <TableHead className="text-right">D</TableHead>
          <TableHead className="text-right">L</TableHead>
          <TableHead className="text-right">SF</TableHead>
          <TableHead className="text-right">SA</TableHead>
          <TableHead className="text-right">Diff</TableHead>
          <TableHead className="text-right text-cyan-300">Pts</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row, idx) => (
          <TableRow key={row.team_id}>
            <TableCell className="font-mono font-bold">
              {idx === 0 ? (
                <span className="inline-flex items-center gap-1 text-amber-400">
                  <Award className="h-4 w-4" />1
                </span>
              ) : (
                <span className="text-slate-400">{idx + 1}</span>
              )}
            </TableCell>
            <TableCell className="font-semibold text-white">
              {row.team_name}
            </TableCell>
            <TableCell className="text-right font-mono text-slate-300 tabular-nums">
              {formatKdr(row.avg_kdr)}
            </TableCell>
            <TableCell className="text-right font-mono tabular-nums">
              {row.played}
            </TableCell>
            <TableCell className="text-right font-mono text-emerald-400 tabular-nums">
              {row.wins}
            </TableCell>
            <TableCell className="text-right font-mono text-slate-400 tabular-nums">
              {row.draws}
            </TableCell>
            <TableCell className="text-right font-mono text-rose-400 tabular-nums">
              {row.losses}
            </TableCell>
            <TableCell className="text-right font-mono tabular-nums">
              {row.score_for}
            </TableCell>
            <TableCell className="text-right font-mono tabular-nums">
              {row.score_against}
            </TableCell>
            <TableCell
              className={cn(
                "text-right font-mono tabular-nums",
                row.score_diff > 0
                  ? "text-emerald-400"
                  : row.score_diff < 0
                    ? "text-rose-400"
                    : "text-slate-400"
              )}
            >
              {row.score_diff > 0 ? `+${row.score_diff}` : row.score_diff}
            </TableCell>
            <TableCell className="text-right font-mono font-bold text-cyan-300 tabular-nums">
              {row.points}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
