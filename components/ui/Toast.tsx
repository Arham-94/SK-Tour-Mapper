"use client";

import React, { createContext, useCallback, useContext, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { cn } from "@/lib/utils";

type ToastType = "success" | "error" | "info" | "warning";

interface ToastItem {
  id: string;
  title: string;
  description?: string;
  type: ToastType;
}

interface ToastContextValue {
  toast: (options: {
    title: string;
    description?: string;
    type?: ToastType;
  }) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    ({
      title,
      description,
      type = "info",
    }: {
      title: string;
      description?: string;
      type?: ToastType;
    }) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { id, title, description, type }]);
      setTimeout(() => {
        dismiss(id);
      }, 4200);
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:bottom-20 z-[60] flex flex-col gap-2 sm:w-96 pointer-events-none"
      >
        <AnimatePresence>
          {toasts.map((item) => {
            const Icon =
              item.type === "success"
                ? CheckCircle2
                : item.type === "error" || item.type === "warning"
                  ? AlertCircle
                  : Info;

            const styleMap: Record<ToastType, string> = {
              success: "border-emerald-500/40 bg-[#0c1d1e]/95 text-emerald-100",
              error: "border-rose-500/40 bg-[#210d17]/95 text-rose-100",
              warning: "border-orange-500/40 bg-[#21150c]/95 text-orange-100",
              info: "border-cyan-500/40 bg-[#0d172c]/95 text-cyan-100",
            };

            const iconColor: Record<ToastType, string> = {
              success: "text-emerald-400",
              error: "text-rose-400",
              warning: "text-orange-400",
              info: "text-cyan-400",
            };

            return (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, y: 16, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 12, scale: 0.96 }}
                className={cn(
                  "pointer-events-auto flex items-start gap-3 rounded-2xl border p-4 shadow-2xl backdrop-blur-md",
                  styleMap[item.type]
                )}
              >
                <Icon className={cn("h-5 w-5 shrink-0 mt-0.5", iconColor[item.type])} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold">{item.title}</p>
                  {item.description && (
                    <p className="mt-0.5 text-xs opacity-80">{item.description}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => dismiss(item.id)}
                  aria-label="Dismiss notification"
                  className="rounded-md p-1 opacity-70 hover:opacity-100 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within ToastProvider");
  }
  return ctx;
}
