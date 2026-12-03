import React from 'react';
import {
  CheckCircle2,
  WifiOff,
  ShieldCheck,
  TrendingUp,
  BadgeDollarSign,
  AlertCircle,
} from 'lucide-react';
import type { ReconstructedResult } from '../types/shadow';

interface ResultsPanelProps {
  result: ReconstructedResult;
  requestedAmount: number;
  termMonths: number;
}

export const ResultsPanel: React.FC<ResultsPanelProps> = ({
  result,
  requestedAmount,
  termMonths,
}) => {
  const { localMetrics, offers, queuedOffline, auditProofHash } = result;

  return (
    <section className="space-y-4 rounded-2xl border border-slate-800/90 bg-[#0b0f17]/95 p-5 shadow-xl">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
              Client-Side Reconstructed Output
            </span>
            {queuedOffline ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-300">
                <WifiOff className="h-3 w-3" />
                OFFLINE LOCAL MODE
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                <CheckCircle2 className="h-3 w-3" />
                ZERO-PII SERVER SYNCED
              </span>
            )}
          </div>
          <p className="mt-1 text-sm font-medium text-slate-100">{result.summaryHeadline}</p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-1.5 text-right">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">WebCrypto Proof</div>
          <div className="font-mono text-[11px] text-sky-300">{auditProofHash}</div>
        </div>
      </div>

      {/* Locally Computed Financial Metrics (Never Sent to Server) */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
          <div className="flex items-center gap-1 text-[11px] text-slate-400">
            <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
            Health Score
          </div>
          <div className="mt-1 font-mono text-lg font-bold text-white">
            {localMetrics.localHealthScore}
            <span className="text-xs font-normal text-slate-400">/100</span>
          </div>
          <div className="text-[10px] text-emerald-400">Computed locally</div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
          <div className="text-[11px] text-slate-400">Exact DTI Ratio</div>
          <div className="mt-1 font-mono text-lg font-bold text-white">
            {(localMetrics.dtiRatio * 100).toFixed(1)}%
          </div>
          <div className="text-[10px] text-sky-300">Sent as: {localMetrics.dtiBucket}</div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
          <div className="text-[11px] text-slate-400">Disposable / mo</div>
          <div className="mt-1 font-mono text-lg font-bold text-white">
            ${localMetrics.monthlyDisposable.toLocaleString()}
          </div>
          <div className="text-[10px] text-slate-400">
            Est. tax {(localMetrics.estimatedTaxRate * 100).toFixed(0)}%
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
          <div className="text-[11px] text-slate-400">Savings Runway</div>
          <div className="mt-1 font-mono text-lg font-bold text-white">
            {localMetrics.savingsRunwayMonths} mo
          </div>
          <div className="text-[10px] text-emerald-400">Never leaves device</div>
        </div>
      </div>

      {/* Personalized Reconstructed Offers */}
      <div className="space-y-2.5">
        {offers.map((offer) => {
          const verdictStyle =
            offer.localAffordabilityVerdict === 'COMFORTABLE'
              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
              : offer.localAffordabilityVerdict === 'STRETCH'
                ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                : 'border-rose-500/40 bg-rose-500/15 text-rose-300';

          return (
            <div
              key={offer.programId}
              className="rounded-xl border border-slate-800 bg-slate-900/50 p-3.5 transition hover:border-slate-700"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <BadgeDollarSign className="h-4 w-4 text-sky-400" />
                    <span className="text-sm font-semibold text-white">{offer.programName}</span>
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                      {offer.lenderCode}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">{offer.underwritingNote}</p>
                </div>

                <span
                  className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold ${verdictStyle}`}
                >
                  {offer.localAffordabilityVerdict}
                </span>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-800/80 pt-2.5 sm:grid-cols-4">
                <div>
                  <div className="text-[10px] text-slate-400">Server APR</div>
                  <div className="font-mono text-sm font-bold text-sky-300">
                    {offer.aprPercent.toFixed(2)}%
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">
                    Local EMI ({termMonths}mo)
                  </div>
                  <div className="font-mono text-sm font-bold text-white">
                    ${offer.personalizedMonthlyPayment.toLocaleString()}/mo
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">Local Borrowing Ceiling</div>
                  <div className="font-mono text-sm font-bold text-emerald-300">
                    ${offer.personalizedMaxBorrowingPower.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">
                    Total Interest on ${requestedAmount.toLocaleString()}
                  </div>
                  <div className="font-mono text-sm font-semibold text-slate-200">
                    ${offer.personalizedTotalInterest.toLocaleString()}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex items-center gap-2 rounded-xl border border-slate-800/80 bg-slate-900/40 px-3 py-2 text-[11px] text-slate-400">
        {queuedOffline ? (
          <>
            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
            <span>
              Restricted connectivity active: local calculations &amp; baseline qualification ran
              without server access. Toggle Online to sync live anonymized lender quotes.
            </span>
          </>
        ) : (
          <>
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            <span>
              Server returned generic APR rules for your anonymized tier; your browser computed exact
              monthly payments and personalized ceiling locally.
            </span>
          </>
        )}
      </div>
    </section>
  );
};
