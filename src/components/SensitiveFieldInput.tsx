import React from 'react';
import { Lock, Shuffle, Globe } from 'lucide-react';
import type { FieldClassification } from '../types/shadow';

interface SensitiveFieldWrapperProps {
  classification?: FieldClassification;
  label: string;
  children: React.ReactNode;
}

export const SensitiveFieldWrapper: React.FC<SensitiveFieldWrapperProps> = ({
  classification,
  label,
  children,
}) => {
  const level = classification?.level ?? 'PUBLIC_SAFE';

  const badgeConfig =
    level === 'CRITICAL_PII'
      ? {
          icon: Lock,
          text: 'LOCAL ONLY',
          classes: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
        }
      : level === 'QUASI_IDENTIFIER'
        ? {
            icon: Shuffle,
            text: 'MINIMIZED',
            classes: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
          }
        : {
            icon: Globe,
            text: 'SAFE',
            classes: 'bg-slate-700/40 text-slate-300 border-slate-600/50',
          };

  const Icon = badgeConfig.icon;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-medium tracking-wide text-slate-300">{label}</label>
        <span
          title={classification?.reason}
          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold tracking-tight ${badgeConfig.classes}`}
        >
          <Icon className="h-2.5 w-2.5" />
          {badgeConfig.text}
        </span>
      </div>
      {children}
    </div>
  );
};
