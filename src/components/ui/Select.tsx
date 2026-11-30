"use client";
import { ReactNode, useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export type SelectOption = { value: string; label: string; hint?: string };

/** Dropdown bertema navy pengganti <select> bawaan browser. */
export function Select({ value, onChange, options, placeholder = "Pilih...", className, buttonClass, ariaLabel, align = "left", icon }: {
  value: string; onChange: (v: string) => void; options: SelectOption[]; placeholder?: string; className?: string; buttonClass?: string; ariaLabel?: string; align?: "left" | "right"; icon?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(-1);
  const ref = useRef<HTMLDivElement>(null);
  const sel = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [open]);

  const pick = (v: string) => { onChange(v); setOpen(false); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape" && open) { e.stopPropagation(); setOpen(false); return; }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) { setOpen(true); setHi(Math.max(0, options.findIndex((o) => o.value === value))); return; }
      setHi((h) => (h + (e.key === "ArrowDown" ? 1 : -1) + options.length) % options.length);
    } else if ((e.key === "Enter" || e.key === " ") && open && hi >= 0) { e.preventDefault(); pick(options[hi].value); }
  };

  return (
    <div ref={ref} className={cn("relative", className)} onKeyDown={onKey}>
      <button type="button" aria-haspopup="listbox" aria-expanded={open} aria-label={ariaLabel}
        onClick={() => { setOpen((o) => !o); setHi(Math.max(0, options.findIndex((o) => o.value === value))); }}
        className={cn("flex h-11 w-full items-center justify-between gap-2 rounded-xl border border-border bg-secondary/40 px-3.5 text-left text-sm font-semibold outline-none transition-colors hover:border-[#7a8cff]/60 focus-visible:border-[#4f6bff] focus-visible:ring-2 focus-visible:ring-[#4f6bff]/30 dark:border-[#7a8cff]/30 dark:bg-white/5", open && "border-[#4f6bff] ring-2 ring-[#4f6bff]/30", buttonClass)}>
        {icon}
        <span className={cn("min-w-0 flex-1 truncate", !sel && "font-medium text-muted-foreground dark:text-[#8a94c4]")}>{sel?.label ?? placeholder}</span>
        <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform dark:text-[#9db0ff]", open && "rotate-180")} />
      </button>
      {open && (
        <div role="listbox" className={cn("absolute top-[calc(100%+6px)] z-[60] max-h-[260px] min-w-full overflow-y-auto rounded-xl border border-border bg-card p-1.5 shadow-[0_24px_48px_-16px_rgba(0,0,0,0.7)] dark:border-[#7a8cff]/30 dark:bg-[#0c1330] anim-pop", align === "right" ? "right-0" : "left-0")}>
          {options.length === 0 && <div className="px-3 py-2.5 text-[13px] text-muted-foreground dark:text-[#8a94c4]">Tidak ada pilihan</div>}
          {options.map((o, i) => {
            const on = o.value === value;
            return (
              <button key={o.value || "_"} type="button" role="option" aria-selected={on} onClick={() => pick(o.value)} onMouseEnter={() => setHi(i)}
                className={cn("flex w-full items-center justify-between gap-3 whitespace-nowrap rounded-lg px-3 py-2.5 text-left text-[13.5px] font-semibold transition-colors", on ? "bg-[#4f6bff]/20 text-[#3b57e8] dark:text-[#d6dcff]" : "text-foreground/90 dark:text-[#c3cbf0]", hi === i && !on && "bg-secondary dark:bg-white/[0.07]")}>
                <span className="flex min-w-0 flex-col"><span className="truncate">{o.label}</span>{o.hint && <span className="text-[11px] font-medium text-muted-foreground dark:text-[#8a94c4]">{o.hint}</span>}</span>
                {on && <Check className="h-4 w-4 shrink-0 text-[#4f6bff] dark:text-[#9db0ff]" strokeWidth={2.6} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
