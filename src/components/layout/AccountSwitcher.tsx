"use client";
import { useEffect, useState } from "react";
import { Wallet } from "lucide-react";
import { Select } from "@/components/ui/Select";

interface Props {
  value: string;
  onChange: (id: string) => void;
}

export default function AccountSwitcher({ value, onChange }: Props) {
  const [accounts, setAccounts] = useState<any[]>([]);

  useEffect(() => {
    fetch("/api/accounts")
      .then((r) => r.json())
      .then((data) => {
        if (!Array.isArray(data)) return;
        setAccounts(data);
        const def = data.find((a: any) => a.isDefault) ?? data[0];
        if (def && !value) onChange(def.id);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Select
      ariaLabel="Pilih akun trading"
      align="right"
      value={value}
      onChange={onChange}
      placeholder="Pilih akun"
      options={accounts.map((a) => ({ value: a.id, label: a.name, hint: a.currency ? `${a.currency}${a.isDefault ? " · utama" : ""}` : a.isDefault ? "utama" : undefined }))}
      className="w-auto min-w-[150px] max-w-[220px]"
      buttonClass="h-10 rounded-xl border-[#7a8cff]/30 bg-[#4f6bff]/10 text-[13px] font-bold text-[#3b57e8] hover:bg-[#4f6bff]/20 dark:bg-[#4f6bff]/15 dark:text-[#c3cbf0]"
      icon={<Wallet className="h-4 w-4 shrink-0 text-[#4f6bff] dark:text-[#9db0ff]" />}
    />
  );
}
