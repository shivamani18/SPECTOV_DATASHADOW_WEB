import { useEffect, useState, useCallback, useRef } from 'react';
import {
  Shield,
  Eye,
  EyeOff,
  Wifi,
  WifiOff,
  Sparkles,
  RefreshCw,
  Lock,
} from 'lucide-react';
import { DEMO_PERSONAS } from './engine/personas';
import { executeShadowWorker } from './engine/workerClient';
import { reconstructPersonalizedResult } from './engine/reconstructor';
import { SensitiveFieldWrapper } from './components/SensitiveFieldInput';
import { ResultsPanel } from './components/ResultsPanel';
import { WiretapInspector } from './components/WiretapInspector';
import type {
  ApplicantProfile,
  PrivacyPolicyMode,
  RemotePolicyResponse,
  ShadowEvaluationSnapshot,
} from './types/shadow';

const INPUT_CLASS =
  'w-full rounded-xl border border-slate-800 bg-slate-950/80 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 outline-none transition focus:border-emerald-500/60 focus:ring-2 focus:ring-emerald-500/20';

export function App() {
  const [selectedPersonaId, setSelectedPersonaId] = useState<string>(DEMO_PERSONAS[0].id);
  const [profile, setProfile] = useState<ApplicantProfile>(DEMO_PERSONAS[0].profile);
  const [policyMode, setPolicyMode] = useState<PrivacyPolicyMode>('zero-trust');
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [showXRay, setShowXRay] = useState<boolean>(true);
  const [snapshot, setSnapshot] = useState<ShadowEvaluationSnapshot | null>(null);
  const [evaluating, setEvaluating] = useState<boolean>(false);
  const evalSequence = useRef(0);

  const runEvaluation = useCallback(async () => {
    const seq = ++evalSequence.current;
    setEvaluating(true);

    try {
      const workerOutput = await executeShadowWorker(profile, policyMode, isOnline);
      if (seq !== evalSequence.current) return;

      let remoteResponse: RemotePolicyResponse | null = null;
      let serverError: string | undefined;

      if (isOnline) {
        try {
          const res = await fetch('/api/evaluate-zero-trust', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(workerOutput.minimizedPayload),
          });
          if (res.ok) {
            remoteResponse = (await res.json()) as RemotePolicyResponse;
          } else {
            const errBody = (await res.json().catch(() => ({}))) as { error?: string };
            serverError = errBody.error || `Server responded ${res.status}`;
          }
        } catch {
          serverError = 'Server unreachable — falling back to local offline policy engine.';
        }
      }

      if (seq !== evalSequence.current) return;

      const result = reconstructPersonalizedResult(
        profile,
        workerOutput.localMetrics,
        remoteResponse,
        workerOutput.minimizedPayload.sessionCommitment
      );

      setSnapshot({
        classification: workerOutput.classification,
        plan: workerOutput.plan,
        localMetrics: workerOutput.localMetrics,
        minimizedPayload: workerOutput.minimizedPayload,
        wiretap: workerOutput.wiretap,
        result,
        serverError,
      });
    } finally {
      if (seq === evalSequence.current) {
        setEvaluating(false);
      }
    }
  }, [profile, policyMode, isOnline]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void runEvaluation();
    }, 120);
    return () => window.clearTimeout(timer);
  }, [runEvaluation]);

  const handlePersonaChange = (personaId: string) => {
    const found = DEMO_PERSONAS.find((p) => p.id === personaId);
    if (!found) return;
    setSelectedPersonaId(found.id);
    setProfile(found.profile);
  };

  const updateField = <K extends keyof ApplicantProfile>(key: K, value: ApplicantProfile[K]) => {
    setProfile((prev) => ({ ...prev, [key]: value }));
  };

  const handleTestZeroTrustGuard = async (): Promise<{ status: number; message: string }> => {
    try {
      const res = await fetch('/api/evaluate-zero-trust', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          protocol: 'datashadow-zt-v1',
          fullName: profile.fullName,
          ssn: profile.ssn,
          email: profile.email,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      return {
        status: res.status,
        message: data.error || 'Rejected by zero-trust boundary.',
      };
    } catch {
      return {
        status: 0,
        message: 'API server offline — start backend (`npm run dev`) to verify server guard.',
      };
    }
  };

  const fields = snapshot?.classification.fields;

  return (
    <div className="min-h-screen text-slate-100">
      {/* Top Navigation & Telemetry Controls */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#07090d]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/40">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-white">
                  DataShadow <span className="text-emerald-400">FinTrust</span>
                </h1>
                <span className="rounded border border-sky-500/30 bg-sky-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-sky-300">
                  SNH-WD-03
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Zero-Trust Browser-First Underwriting &amp; X-Ray Split Execution
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Persona Picker */}
            <div className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/70 px-2.5 py-1.5">
              <Sparkles className="h-3.5 w-3.5 text-amber-400" />
              <select
                aria-label="Demo Persona"
                value={selectedPersonaId}
                onChange={(e) => handlePersonaChange(e.target.value)}
                className="bg-transparent text-xs font-medium text-slate-200 outline-none"
              >
                {DEMO_PERSONAS.map((persona) => (
                  <option key={persona.id} value={persona.id} className="bg-slate-900 text-slate-100">
                    {persona.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Privacy Mode Selector */}
            <div className="flex rounded-xl border border-slate-800 bg-slate-900/70 p-0.5">
              {(
                [
                  { id: 'zero-trust', label: 'Zero-Trust' },
                  { id: 'balanced', label: 'Balanced' },
                  { id: 'legacy-sim', label: 'Legacy Leak Sim' },
                ] as const
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setPolicyMode(mode.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                    policyMode === mode.id
                      ? mode.id === 'legacy-sim'
                        ? 'bg-rose-500/20 text-rose-200 ring-1 ring-rose-500/40'
                        : 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-500/40'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>

            {/* Connectivity Simulator */}
            <button
              type="button"
              onClick={() => setIsOnline((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                isOnline
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                  : 'border-amber-500/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
              }`}
            >
              {isOnline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
              {isOnline ? 'Online' : 'Offline Mode'}
            </button>

            {/* X-Ray Toggle */}
            <button
              type="button"
              onClick={() => setShowXRay((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/25"
            >
              {showXRay ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              {showXRay ? 'Hide X-Ray' : 'Show X-Ray'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Split Workspace */}
      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
        <div
          className={`grid gap-6 ${
            showXRay ? 'lg:grid-cols-12' : 'mx-auto max-w-4xl grid-cols-1'
          }`}
        >
          {/* Left Column: Realistic FinTech Application + Reconstructed Output */}
          <div className={`space-y-6 ${showXRay ? 'lg:col-span-6' : ''}`}>
            <section className="rounded-2xl border border-slate-800/90 bg-[#0b0f17]/95 p-5 shadow-xl">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
                <div>
                  <h2 className="text-sm font-semibold text-white">
                    Personal Loan &amp; Underwriting Application
                  </h2>
                  <p className="text-xs text-slate-400">
                    Edit any sensitive field or paste SSN/card/medical notes — watch X-Ray intercept
                    in real time.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void runEvaluation()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-600"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${evaluating ? 'animate-spin' : ''}`} />
                  Re-Evaluate
                </button>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <SensitiveFieldWrapper label="Full Legal Name" classification={fields?.fullName}>
                  <input
                    type="text"
                    value={profile.fullName}
                    onChange={(e) => updateField('fullName', e.target.value)}
                    className={INPUT_CLASS}
                  />
                </SensitiveFieldWrapper>

                <SensitiveFieldWrapper label="Email Address" classification={fields?.email}>
                  <input
                    type="email"
                    value={profile.email}
                    onChange={(e) => updateField('email', e.target.value)}
                    className={INPUT_CLASS}
                  />
                </SensitiveFieldWrapper>

                <SensitiveFieldWrapper label="SSN / Tax ID" classification={fields?.ssn}>
                  <div className="relative">
                    <input
                      type="text"
                      value={profile.ssn}
                      onChange={(e) => updateField('ssn', e.target.value)}
                      className={`${INPUT_CLASS} font-mono`}
                    />
                    <Lock className="pointer-events-none absolute right-3 top-2.5 h-4 w-4 text-emerald-500/60" />
                  </div>
                </SensitiveFieldWrapper>

                <SensitiveFieldWrapper label="Phone Number" classification={fields?.phone}>
                  <input
                    type="text"
                    value={profile.phone}
                    onChange={(e) => updateField('phone', e.target.value)}
                    className={INPUT_CLASS}
                  />
                </SensitiveFieldWrapper>

                <SensitiveFieldWrapper label="Date of Birth" classification={fields?.dateOfBirth}>
                  <input
                    type="date"
                    value={profile.dateOfBirth}
                    onChange={(e) => updateField('dateOfBirth', e.target.value)}
                    className={INPUT_CLASS}
                  />
                </SensitiveFieldWrapper>

                <SensitiveFieldWrapper label="Postal ZIP Code" classification={fields?.zipCode}>
                  <input
                    type="text"
                    value={profile.zipCode}
                    onChange={(e) => updateField('zipCode', e.target.value)}
                    className={`${INPUT_CLASS} font-mono`}
                  />
                </SensitiveFieldWrapper>

                <SensitiveFieldWrapper label="Annual Gross Income ($)" classification={fields?.annualIncome}>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    value={profile.annualIncome}
                    onChange={(e) => updateField('annualIncome', Number(e.target.value) || 0)}
                    className={`${INPUT_CLASS} font-mono`}
                  />
                </SensitiveFieldWrapper>

                <SensitiveFieldWrapper label="Monthly Debt ($)" classification={fields?.monthlyDebt}>
                  <input
                    type="number"
                    min={0}
                    step={50}
                    value={profile.monthlyDebt}
                    onChange={(e) => updateField('monthlyDebt', Number(e.target.value) || 0)}
                    className={`${INPUT_CLASS} font-mono`}
                  />
                </SensitiveFieldWrapper>

                <SensitiveFieldWrapper label="Liquid Cash Savings ($)" classification={fields?.liquidSavings}>
                  <input
                    type="number"
                    min={0}
                    step={500}
                    value={profile.liquidSavings}
                    onChange={(e) => updateField('liquidSavings', Number(e.target.value) || 0)}
                    className={`${INPUT_CLASS} font-mono`}
                  />
                </SensitiveFieldWrapper>

                <SensitiveFieldWrapper label="Credit Score" classification={fields?.creditScore}>
                  <input
                    type="number"
                    min={300}
                    max={850}
                    value={profile.creditScore}
                    onChange={(e) => updateField('creditScore', Number(e.target.value) || 300)}
                    className={`${INPUT_CLASS} font-mono`}
                  />
                </SensitiveFieldWrapper>

                <SensitiveFieldWrapper
                  label="Requested Loan ($)"
                  classification={fields?.requestedAmount}
                >
                  <input
                    type="number"
                    min={1000}
                    step={500}
                    value={profile.requestedAmount}
                    onChange={(e) => updateField('requestedAmount', Number(e.target.value) || 1000)}
                    className={`${INPUT_CLASS} font-mono`}
                  />
                </SensitiveFieldWrapper>

                <SensitiveFieldWrapper label="Loan Purpose" classification={fields?.loanPurpose}>
                  <select
                    value={profile.loanPurpose}
                    onChange={(e) =>
                      updateField(
                        'loanPurpose',
                        e.target.value as ApplicantProfile['loanPurpose']
                      )
                    }
                    className={INPUT_CLASS}
                  >
                    <option value="home_improvement">Home Improvement</option>
                    <option value="debt_consolidation">Debt Consolidation</option>
                    <option value="medical">Medical Expenses</option>
                    <option value="business">Small Business</option>
                    <option value="education">Education</option>
                  </select>
                </SensitiveFieldWrapper>

                <div className="sm:col-span-2">
                  <SensitiveFieldWrapper
                    label="Repayment Term"
                    classification={fields?.termMonths}
                  >
                    <div className="grid grid-cols-4 gap-2">
                      {([24, 36, 48, 60] as const).map((months) => (
                        <button
                          key={months}
                          type="button"
                          onClick={() => updateField('termMonths', months)}
                          className={`rounded-xl border py-2 font-mono text-xs font-semibold transition ${
                            profile.termMonths === months
                              ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                              : 'border-slate-800 bg-slate-950/70 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {months} mo
                        </button>
                      ))}
                    </div>
                  </SensitiveFieldWrapper>
                </div>

                <div className="sm:col-span-2">
                  <SensitiveFieldWrapper
                    label="Applicant Context / Hardship Notes (Unstructured Text)"
                    classification={fields?.hardshipNotes}
                  >
                    <textarea
                      rows={3}
                      value={profile.hardshipNotes}
                      onChange={(e) => updateField('hardshipNotes', e.target.value)}
                      placeholder="Try typing an SSN, credit card, email, or medical diagnosis..."
                      className={INPUT_CLASS}
                    />
                  </SensitiveFieldWrapper>
                </div>
              </div>
            </section>

            {snapshot && (
              <ResultsPanel
                result={snapshot.result}
                requestedAmount={profile.requestedAmount}
                termMonths={profile.termMonths}
              />
            )}
          </div>

          {/* Right Column: DataShadow X-Ray Inspector */}
          {showXRay && snapshot && (
            <div className="lg:col-span-6">
              <div className="lg:sticky lg:top-20">
                <WiretapInspector
                  snapshot={snapshot}
                  profile={profile}
                  policyMode={policyMode}
                  onTestZeroTrustGuard={handleTestZeroTrustGuard}
                />
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

export default App;
