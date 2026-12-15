"use client";

import React, { useRef, useState } from "react";
import { ImagePlus, Trash2, UploadCloud } from "lucide-react";
import { processTournamentThumbnail } from "@/lib/image";
import { Button } from "@/components/ui";
import { cn } from "@/lib/utils";

export interface ThumbnailUploaderProps {
  value: string | null;
  onChange: (dataUrl: string | null) => void;
}

export function ThumbnailUploader({
  value,
  onChange,
}: ThumbnailUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setProcessing(true);
    try {
      const compressed = await processTournamentThumbnail(file);
      onChange(compressed);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to process thumbnail."
      );
    } finally {
      setProcessing(false);
      if (inputRef.current) {
        inputRef.current.value = "";
      }
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="block text-sm font-medium text-slate-200">
          Tournament Thumbnail{" "}
          <span className="text-xs text-slate-400 font-normal">(Optional)</span>
        </label>
        {value && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              onChange(null);
              setError(null);
            }}
            className="text-rose-300 hover:text-rose-200"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Remove
          </Button>
        )}
      </div>

      {value ? (
        <div className="relative overflow-hidden rounded-2xl border border-slate-700/80 bg-slate-950">
          <img
            src={value}
            alt="Tournament thumbnail preview"
            className="max-h-52 w-full object-cover"
          />
          <div className="flex items-center justify-between border-t border-slate-800 bg-slate-900/90 px-3.5 py-2 text-xs text-slate-300">
            <span>Compressed & ready (max 1000px)</span>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="font-semibold text-cyan-400 hover:text-cyan-300 cursor-pointer"
            >
              Replace image
            </button>
          </div>
        </div>
      ) : (
        <div
          role="button"
          tabIndex={0}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            void handleFile(e.dataTransfer.files?.[0]);
          }}
          className={cn(
            "flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-6 text-center transition-colors cursor-pointer",
            dragging
              ? "border-cyan-400 bg-cyan-500/10"
              : "border-slate-700/80 bg-slate-950/60 hover:border-cyan-500/60"
          )}
        >
          {processing ? (
            <UploadCloud className="h-7 w-7 text-cyan-400 animate-pulse mb-2" />
          ) : (
            <ImagePlus className="h-7 w-7 text-cyan-400 mb-2" />
          )}
          <span className="text-sm font-semibold text-slate-200">
            {processing
              ? "Compressing thumbnail..."
              : "Drag & drop or click to upload banner"}
          </span>
          <span className="mt-1 text-xs text-slate-500">
            PNG, JPG, or WebP • Max 3 MB • Auto-resized to 1000px
          </span>
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={(e) => void handleFile(e.target.files?.[0])}
        className="sr-only"
      />

      {error && <p className="text-xs font-medium text-rose-400">{error}</p>}
    </div>
  );
}
