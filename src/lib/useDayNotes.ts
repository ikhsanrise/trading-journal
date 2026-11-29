"use client";
import { useCallback, useEffect, useState } from "react";

/** Tanggal (yyyy-MM-dd) pada bulan tertentu yang sudah punya catatan harian. */
export function useNoteDates(month: string) {
  const [dates, setDates] = useState<Set<string>>(new Set());
  const load = useCallback(() => {
    let live = true;
    fetch(`/api/day-notes?month=${month}`)
      .then((r) => (r.ok ? r.json() : { dates: [] }))
      .then((d) => { if (live) setDates(new Set<string>(d.dates ?? [])); })
      .catch(() => {});
    return () => { live = false; };
  }, [month]);
  useEffect(() => load(), [load]);
  return { dates, refresh: load };
}
