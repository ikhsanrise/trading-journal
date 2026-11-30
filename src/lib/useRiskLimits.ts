"use client";
import { useCallback, useEffect, useState } from "react";

export type RiskData = {
  currency: string;
  limit: { dailyMaxLoss: number | null; weeklyMaxLoss: number | null; dailyMaxTrades: number | null } | null;
  today: { pnl: number; count: number };
  week: { pnl: number };
  breachDays: string[];
};
const EVT = "risk-limits-changed";
export const notifyRiskLimits = () => { if (typeof window !== "undefined") window.dispatchEvent(new Event(EVT)); };

export function useRiskLimits(accountId?: string) {
  const [data, setData] = useState<RiskData | null>(null);
  const load = useCallback(() => {
    if (!accountId) return;
    fetch(`/api/risk-limits?accountId=${accountId}`).then((r) => (r.ok ? r.json() : null)).then((d) => d && setData(d)).catch(() => {});
  }, [accountId]);
  useEffect(() => { load(); window.addEventListener(EVT, load); return () => window.removeEventListener(EVT, load); }, [load]);
  return { data, refresh: load };
}
