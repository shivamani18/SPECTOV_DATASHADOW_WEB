import React, { useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  Activity,
  GitBranch,
  ScanSearch,
  Zap,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import type {
  ApplicantProfile,
  DetectedSpan,
  PrivacyPolicyMode,
  ShadowEvaluationSnapshot,
} from '../types/shadow';
import { ExecutionDagView } from './ExecutionDagView';

interface WiretapInspectorProps {
  snapshot: ShadowEvaluationSnapshot;
  profile: ApplicantProfile;
  policyMode: PrivacyPolicyMode;
  onTestZeroTrustGuard: () => Promise<{ status: number; message: string }>;
}

type InspectorTab = 'wiretap' | 'dag' | 'classifier';

function renderHighlightedNotes(text: string, spans: DetectedSpan[]) {
  if (!text) return <span className="italic text-slate-500">No notes entered.</span>;
  if (spans.length === 0) return <span className="text-slate-300">{text}</span>;

  const chunks: React.ReactNode[] = [];
  let cursor = 0;
  spans.forEach((span, idx) => {
    if (span.start > cursor) {
      chunks.push(<span key={`plain-${idx}`}>{text.slice(cursor, span.start)}</span>);
    }
    chunks.push(
      <span
        key={`span-${idx}`}
        title={`${span.entityType} (${Math.round(span.confidence * 100)}%): ${span.reason}`}
        className="mx-0.5 inline-flex items-center gap-1 rounded border border-rose-500/40 bg-rose-500/20 px-1.5 py-0.5 font-mono text-[11px] text-rose-200"
      >
        <span>{span.text}</span>
        <span className="rounded bg-rose-500/40 px-1 text-[9px] font-bold uppercase text-white">
          {span.entityType}
        </span>
      </span>
    );
    cursor = span.end;
  });
  if (cursor < text.length) {
    chunks.push(<span key="tail">{text.slice(cursor)}</span>);
  }
  return chunks;
}

export const WiretapInspector: React.FC<WiretapInspectorProps> = ({
  snapshot,
  profile,
  policyMode,
  onTestZeroTrustGuard,
}) => {
  const [activeTab, setActiveTab] = useState<InspectorTab>('wiretap');
  const [guardProbe, setGuardProbe] = useState<{ status: number; message: string } | null>(null);
  const [probing, setProbing] = useState(false);

  const { wiretap, classification, plan } = snapshot;
  const isLegacy = policyMode === 'legacy-sim';

  const handleGuardProbe = async () => {
    setProbing(true);
    try {
      const res = await onTestZeroTrustGuard();
      setGuardProbe(res);
    } finally {
      setProbing(false);
    }
  };

  return (
    <aside className="flex flex-col rounded-2xl border border-slate-800/90 bg-[#0b0f17]/95 shadow-2xl shadow-black/50 backdrop-blur">
      {/* X-Ray Header */}
      <div className="border-b border-slate-800/80 px-4 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
              <Activity className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">DataShadow X-Ray Inspector</h2>
              <p className="text-[11px] text-slate-400">
                Real-time wiretap, execution splitter &amp; local PII firewall
              </p>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold ${
              isLegacy
                ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
            }`}
          >
            {isLegacy ? (
              <>
                <ShieldAlert className="h-3.5 w-3.5" />
                LEGACY LEAK SIM
              </>
            ) : (
              <>
                <ShieldCheck className="h-3.5 w-3.5" />
                0 PII TRANSMITTED
              </>
            )}
          </span>
        </div>

        {/* Metrics Strip */}
        <div className="mt-3 grid grid-cols-4 gap-2">
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 px-2.5 py-2">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Minimized</div>
            <div className="mt-0.5 font-mono text-base font-bold text-emerald-400">
              {wiretap.dataMinimizationPercent}%
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 px-2.5 py-2">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Wire Size</div>
            <div className="mt-0.5 font-mono text-base font-bold text-sky-300">
              {wiretap.actualWireBytes}B
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 px-2.5 py-2">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Blocked PII</div>
            <div className="mt-0.5 font-mono text-base font-bold text-white">
              {classification.criticalCount} fields
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 px-2.5 py-2">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Worker</div>
            <div className="mt-0.5 font-mono text-base font-bold text-amber-300">
              {wiretap.workerComputeMs}ms
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mt-3 grid grid-cols-3 gap-1.5 rounded-xl bg-slate-900/80 p-1">
          <button
            type="button"
            onClick={() => setActiveTab('wiretap')}
            className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium transition ${
              activeTab === 'wiretap'
                ? 'bg-slate-800 text-white shadow'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <ScanSearch className="h-3.5 w-3.5" />
            Wiretap Diff
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('dag')}
            className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium transition ${
              activeTab === 'dag'
                ? 'bg-slate-800 text-white shadow'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <GitBranch className="h-3.5 w-3.5" />
            Execution DAG
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('classifier')}
            className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium transition ${
              activeTab === 'classifier'
                ? 'bg-slate-800 text-white shadow'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            PII Scanner ({classification.unstructuredEntities.length})
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {activeTab === 'wiretap' && (
          <div className="space-y-3">
            {/* Side-by-side comparison */}
            <div className="rounded-xl border border-rose-500/30 bg-rose-950/15 p-3">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-rose-300">
                  <XCircle className="h-3.5 w-3.5" />
                  Traditional Centralized App (Would Transmit)
                </span>
                <span className="font-mono text-[11px] text-rose-300">
                  {wiretap.traditionalBytes}B • {wiretap.traditionalPiiFieldsExposed} PII fields
                </span>
              </div>
              <pre className="mt-2 max-h-44 overflow-auto rounded-lg bg-black/50 p-2.5 font-mono text-[11px] leading-relaxed text-rose-200/90">
                {JSON.stringify(wiretap.traditionalPayload, null, 2)}
              </pre>
            </div>

            <div
              className={`rounded-xl border p-3 ${
                isLegacy
                  ? 'border-rose-500/40 bg-rose-950/20'
                  : 'border-emerald-500/35 bg-emerald-950/15'
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`flex items-center gap-1.5 text-xs font-semibold ${
                    isLegacy ? 'text-rose-300' : 'text-emerald-300'
                  }`}
                >
                  {isLegacy ? (
                    <ShieldAlert className="h-3.5 w-3.5" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  {isLegacy
                    ? 'Legacy Simulation Active (Unprotected Egress)'
                    : 'DataShadow Actual Network Payload'}
                </span>
                <span
                  className={`font-mono text-[11px] ${
                    isLegacy ? 'text-rose-300' : 'text-emerald-300'
                  }`}
                >
                  {wiretap.actualWireBytes}B • {wiretap.actualPiiFieldsExposed} PII fields
                </span>
              </div>
              <pre
                className={`mt-2 max-h-52 overflow-auto rounded-lg bg-black/50 p-2.5 font-mono text-[11px] leading-relaxed ${
                  isLegacy ? 'text-rose-200' : 'text-emerald-200/95'
                }`}
              >
                {JSON.stringify(wiretap.actualWirePayload, null, 2)}
              </pre>
            </div>

            {/* Live Server Boundary Verification */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-slate-200">
                    Server-Side Zero-Trust Firewall Proof
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Try sending raw PII directly to <code className="text-sky-300">/api/evaluate-zero-trust</code>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleGuardProbe}
                  disabled={probing}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25 disabled:opacity-50"
                >
                  <Zap className="h-3.5 w-3.5" />
                  {probing ? 'Testing...' : 'Simulate PII Leak'}
                </button>
              </div>
              {guardProbe && (
                <div className="mt-2.5 rounded-lg border border-slate-700/70 bg-black/50 p-2.5 font-mono text-[11px] text-slate-200">
                  <span className="font-bold text-amber-300">HTTP {guardProbe.status}:</span>{' '}
                  {guardProbe.message}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'dag' && <ExecutionDagView plan={plan} />}

        {activeTab === 'classifier' && (
          <div className="space-y-3">
            {/* Unstructured Text Live NER/Regex Highlighter */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white">
                  Unstructured Narrative PII Detection
                </span>
                <span className="font-mono text-[11px] text-rose-300">
                  {classification.unstructuredEntities.length} entities caught
                </span>
              </div>
              <div className="mt-2 rounded-lg border border-slate-800 bg-black/40 p-2.5 text-xs leading-relaxed text-slate-200">
                {renderHighlightedNotes(profile.hardshipNotes, classification.unstructuredEntities)}
              </div>
              <div className="mt-2 text-[11px] text-slate-400">Sanitized local preview:</div>
              <div className="mt-1 rounded-lg border border-emerald-500/25 bg-emerald-950/15 p-2 font-mono text-[11px] text-emerald-200">
                {classification.redactedNotesPreview || '—'}
              </div>
            </div>

            {/* Field Classification Matrix */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
              <div className="mb-2 text-xs font-semibold text-white">
                Per-Field Sensitivity &amp; Routing Table
              </div>
              <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
                {Object.values(classification.fields).map((item) => (
                  <div
                    key={item.field}
                    className="flex items-start justify-between gap-2 rounded-lg border border-slate-800/80 bg-black/30 px-2.5 py-2"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-slate-200">{item.label}</span>
                        <span className="font-mono text-[10px] text-slate-500">
                          {Math.round(item.confidence * 100)}% conf
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-400">{item.reason}</p>
                    </div>
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                        item.level === 'CRITICAL_PII'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : item.level === 'QUASI_IDENTIFIER'
                            ? 'bg-sky-500/15 text-sky-300'
                            : 'bg-slate-700/60 text-slate-300'
                      }`}
                    >
                      {item.routeDecision}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
