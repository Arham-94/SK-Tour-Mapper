"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  Crop,
  ImagePlus,
  Move,
  RotateCcw,
  Trash2,
  UploadCloud,
  ZoomIn,
} from "lucide-react";
import {
  computeCoverDrawRect,
  exportCroppedThumbnail,
  loadThumbnailSource,
  type CropParams,
} from "@/lib/image";
import { Button } from "@/components/ui";
import { cn } from "@/lib/utils";

export interface ThumbnailUploaderProps {
  value: string | null;
  onChange: (dataUrl: string | null) => void;
}

const DEFAULT_CROP: CropParams = { panX: 0, panY: 0, zoom: 1 };

export function ThumbnailUploader({
  value,
  onChange,
}: ThumbnailUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const cropBoxRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    startPanX: number;
    startPanY: number;
    maxShiftX: number;
    maxShiftY: number;
  } | null>(null);

  const [draggingFile, setDraggingFile] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [metaText, setMetaText] = useState<string | null>(null);

  // Active 16:9 crop session
  const [cropSource, setCropSource] = useState<{
    objectUrl: string;
    width: number;
    height: number;
  } | null>(null);
  const [crop, setCrop] = useState<CropParams>(DEFAULT_CROP);
  const [boxSize, setBoxSize] = useState<{ width: number; height: number }>({
    width: 480,
    height: 270,
  });

  useEffect(() => {
    return () => {
      if (cropSource?.objectUrl) {
        URL.revokeObjectURL(cropSource.objectUrl);
      }
    };
  }, [cropSource]);

  const measureBox = useCallback(() => {
    if (!cropBoxRef.current) return;
    const rect = cropBoxRef.current.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      setBoxSize({ width: rect.width, height: rect.height });
    }
  }, []);

  useEffect(() => {
    if (!cropSource) return;
    measureBox();
    window.addEventListener("resize", measureBox);
    return () => window.removeEventListener("resize", measureBox);
  }, [cropSource, measureBox]);

  const cancelCrop = () => {
    if (cropSource?.objectUrl) {
      URL.revokeObjectURL(cropSource.objectUrl);
    }
    setCropSource(null);
    setCrop(DEFAULT_CROP);
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setProcessing(true);
    try {
      const loaded = await loadThumbnailSource(file);
      if (cropSource?.objectUrl) {
        URL.revokeObjectURL(cropSource.objectUrl);
      }
      setCropSource(loaded);
      setCrop(DEFAULT_CROP);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load thumbnail image."
      );
    } finally {
      setProcessing(false);
      if (inputRef.current) {
        inputRef.current.value = "";
      }
    }
  };

  const handleApplyCrop = async () => {
    if (!cropSource) return;
    setError(null);
    setProcessing(true);
    try {
      const res = await exportCroppedThumbnail(cropSource.objectUrl, crop);
      onChange(res.dataUrl);
      const kb = Math.max(1, Math.round(res.byteSize / 1024));
      setMetaText(`1280×720 ${res.format.toUpperCase()} • ${kb} KB`);
      cancelCrop();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to export cropped thumbnail."
      );
    } finally {
      setProcessing(false);
    }
  };

  const previewRect = cropSource
    ? computeCoverDrawRect(
        cropSource.width,
        cropSource.height,
        boxSize.width,
        boxSize.height,
        crop
      )
    : null;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!previewRect) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      startPanX: crop.panX,
      startPanY: crop.panY,
      maxShiftX: previewRect.maxShiftX,
      maxShiftY: previewRect.maxShiftY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const active = dragRef.current;
    if (!active) return;
    const dx = e.clientX - active.startX;
    const dy = e.clientY - active.startY;
    const nextPanX =
      active.maxShiftX > 0
        ? Math.max(-1, Math.min(1, active.startPanX + dx / active.maxShiftX))
        : 0;
    const nextPanY =
      active.maxShiftY > 0
        ? Math.max(-1, Math.min(1, active.startPanY + dy / active.maxShiftY))
        : 0;
    setCrop((prev) => ({ ...prev, panX: nextPanX, panY: nextPanY }));
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <label className="block text-sm font-medium text-slate-200">
            Tournament Thumbnail{" "}
            <span className="text-xs text-slate-400 font-normal">
              (Optional)
            </span>
          </label>
          <p className="text-[11px] text-slate-400">
            Recommended 1280x720 (16:9) • PNG, JPG, or WebP (max 3 MB)
          </p>
        </div>
        {value && !cropSource && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              onChange(null);
              setMetaText(null);
              setError(null);
            }}
            className="text-rose-300 hover:text-rose-200"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Remove
          </Button>
        )}
      </div>

      {cropSource && previewRect ? (
        <div className="rounded-2xl border border-cyan-500/45 bg-slate-950/90 p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-cyan-300">
              <Crop className="h-3.5 w-3.5" />
              Crop to 16:9 (1280×720)
            </span>
            <span className="inline-flex items-center gap-1 text-slate-400">
              <Move className="h-3 w-3" />
              Drag to reposition
            </span>
          </div>

          {(cropSource.width < 640 || cropSource.height < 360) && (
            <p className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200">
              Small source image ({cropSource.width}×{cropSource.height}px) will be
              upscaled smoothly to 1280×720.
            </p>
          )}

          <div
            ref={cropBoxRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="relative aspect-video w-full overflow-hidden rounded-xl border border-slate-700 bg-slate-950 cursor-grab active:cursor-grabbing touch-none select-none"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={cropSource.objectUrl}
              alt="Crop preview"
              draggable={false}
              style={{
                width: `${previewRect.drawW}px`,
                height: `${previewRect.drawH}px`,
                transform: `translate3d(${previewRect.destX}px, ${previewRect.destY}px, 0)`,
                maxWidth: "none",
              }}
              className="pointer-events-none select-none"
            />
            {/* Rule of thirds guide overlay */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3"
            >
              {Array.from({ length: 9 }).map((_, idx) => (
                <div
                  key={idx}
                  className="border border-white/10"
                />
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <label className="flex items-center gap-2.5 flex-1 text-xs text-slate-300">
              <ZoomIn className="h-4 w-4 text-cyan-400 shrink-0" />
              <span className="shrink-0">Zoom</span>
              <input
                type="range"
                aria-label="Zoom thumbnail"
                min={1}
                max={3}
                step={0.05}
                value={crop.zoom}
                onChange={(e) =>
                  setCrop((prev) => ({
                    ...prev,
                    zoom: Number.parseFloat(e.target.value),
                  }))
                }
                className="w-full accent-cyan-400 cursor-pointer"
              />
              <span className="w-10 text-right font-mono text-cyan-300">
                {crop.zoom.toFixed(2)}×
              </span>
            </label>

            <div className="flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setCrop(DEFAULT_CROP)}
                title="Reset position and zoom"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={cancelCrop}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                loading={processing}
                onClick={handleApplyCrop}
              >
                <Check className="h-3.5 w-3.5" />
                Apply Crop
              </Button>
            </div>
          </div>
        </div>
      ) : value ? (
        <div className="relative overflow-hidden rounded-2xl border border-slate-700/80 bg-slate-950">
          <div className="aspect-video w-full overflow-hidden bg-slate-950">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={value}
              alt="Tournament thumbnail preview"
              className="h-full w-full object-cover"
            />
          </div>
          <div className="flex items-center justify-between border-t border-slate-800 bg-slate-900/90 px-3.5 py-2 text-xs text-slate-300">
            <span>{metaText ?? "16:9 thumbnail ready"}</span>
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
            setDraggingFile(true);
          }}
          onDragLeave={() => setDraggingFile(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDraggingFile(false);
            void handleFile(e.dataTransfer.files?.[0]);
          }}
          className={cn(
            "flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-6 text-center transition-colors cursor-pointer",
            draggingFile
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
              ? "Loading image..."
              : "Drag & drop or click to upload banner"}
          </span>
          <span className="mt-1 text-xs text-slate-400">
            Recommended 1280×720 (16:9) • PNG, JPG, or WebP • Max 3 MB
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
