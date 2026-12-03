import React from 'react';
import { Cpu, Cloud, WifiOff, AlertTriangle, ArrowDown } from 'lucide-react';
import type { ExecutionLocation, ExecutionPlan } from '../types/shadow';

interface ExecutionDagViewProps {
  plan: ExecutionPlan;
}

const LOCATION_STYLE: Record<
  ExecutionLocation,
  {
    badge: string;
    border: string;
    label: string;
    icon: React.FC<{ className?: string }>;
  }
> = {
  LOCAL_WORKER: {
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
    border: 'border-emerald-500/30 bg-emerald-950/15',
    label: 'BROWSER WORKER (LOCAL)',
    icon: Cpu,
  },
  DERIVED_REMOTE: {
    badge: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
    border: 'border-sky-500/30 bg-sky-950/15',
    label: 'REMOTE SERVER (ZERO-PII)',
    icon: Cloud,
  },
  QUEUED_OFFLINE: {
    badge: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    border: 'border-amber-500/30 bg-amber-950/15',
    label: 'QUEUED (OFFLINE MODE)',
    icon: WifiOff,
  },
  REMOTE_DIRECT: {
    badge: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
    border: 'border-rose-500/40 bg-rose-950/20',
    label: 'RAW REMOTE (LEAK RISK)',
    icon: AlertTriangle,
  },
};

export const ExecutionDagView: React.FC<ExecutionDagViewProps> = ({ plan }) => {
  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between text-xs text-slate-400">
        <span>Automatic Split-Execution DAG</span>
        <span className="font-mono text-[11px] text-slate-300">
          Policy: <strong className="text-white uppercase">{plan.policyMode}</strong>
        </span>
      </div>

      <div className="space-y-1.5">
        {plan.nodes.map((node, index) => {
          const style = LOCATION_STYLE[node.location];
          const Icon = style.icon;
          return (
            <React.Fragment key={node.id}>
              <div className={`rounded-xl border p-3 transition-colors ${style.border}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-100">{node.title}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] text-slate-400">
                      {node.latencyMs > 0 ? `${node.latencyMs}ms` : 'deferred'}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${style.badge}`}
                    >
                      <Icon className="h-2.5 w-2.5" />
                      {style.label}
                    </span>
                  </div>
                </div>
                <p className="mt-1 text-[11px] text-slate-300">{node.reason}</p>
                <div className="mt-1.5 flex items-center justify-between text-[10px] font-mono text-slate-400">
                  <span>Scope: {node.dataHandled}</span>
                </div>
              </div>
              {index < plan.nodes.length - 1 && (
                <div className="flex justify-center py-0.5">
                  <ArrowDown className="h-3.5 w-3.5 text-slate-600" />
                </div>
              )}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};
