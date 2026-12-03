import type {
  ClassificationReport,
  ExecutionLocation,
  ExecutionNode,
  ExecutionPlan,
  PrivacyPolicyMode,
} from '../types/shadow';

/**
 * Automatic Execution Planner (DAG Splitter).
 * Dynamically decides whether each computation node runs inside the Browser Web Worker,
 * runs remotely on derived minimal features, or queues locally when offline.
 */
export function buildExecutionPlan(
  classification: ClassificationReport,
  policyMode: PrivacyPolicyMode,
  isOnline: boolean,
  workerMs: number
): ExecutionPlan {
  const isLegacy = policyMode === 'legacy-sim';
  const isStrict = policyMode === 'zero-trust';

  const remoteNodeLocation: ExecutionLocation = !isOnline
    ? 'QUEUED_OFFLINE'
    : isLegacy
      ? 'REMOTE_DIRECT'
      : 'DERIVED_REMOTE';

  const nodes: ExecutionNode[] = [
    {
      id: 'pii_scan',
      title: '1. Sensitive-Data Classifier',
      description: 'Hybrid Luhn/regex/NLP scanner tags PII & free-text entities.',
      dependsOn: [],
      location: 'LOCAL_WORKER',
      reason: `Tagged ${classification.criticalCount} CRITICAL_PII & ${classification.quasiCount} QUASI_IDENTIFIER fields in isolated worker.`,
      latencyMs: Math.max(1, Math.round(workerMs * 0.3)),
      dataHandled: 'Raw form inputs + narrative notes',
    },
    {
      id: 'local_financial_math',
      title: '2. Local Financial & Tax Engine',
      description: 'Computes exact DTI, disposable income, runway & health score.',
      dependsOn: ['pii_scan'],
      location: isLegacy && isOnline ? 'REMOTE_DIRECT' : 'LOCAL_WORKER',
      reason: isLegacy
        ? 'Legacy simulation sends raw salary/debt to server for computation.'
        : 'Exact income, debt, and savings never leave browser memory.',
      latencyMs: Math.max(1, Math.round(workerMs * 0.35)),
      dataHandled: 'Exact income, debt, savings, credit score',
    },
    {
      id: 'data_minimizer',
      title: '3. k-Anon Bucketing & WebCrypto Blinding',
      description: 'Transforms quasi-IDs into coarse bands + SHA-256 commitment.',
      dependsOn: ['local_financial_math'],
      location: isLegacy ? 'REMOTE_DIRECT' : 'LOCAL_WORKER',
      reason: isLegacy
        ? 'Bypassed in legacy mode — raw JSON forwarded directly.'
        : isStrict
          ? 'Strict Zero-Trust strips all CRITICAL_PII and drops raw narrative text.'
          : 'Balanced mode generalizes quasi-IDs before network egress.',
      latencyMs: Math.max(1, Math.round(workerMs * 0.35)),
      dataHandled: 'Derived bands + salted SHA-256 commitment',
    },
    {
      id: 'remote_policy_eval',
      title: '4. Lender Policy & Rate Engine',
      description: 'Evaluates anonymized tier against underwriting rate tables.',
      dependsOn: ['data_minimizer'],
      location: remoteNodeLocation,
      reason: !isOnline
        ? 'Connectivity restricted: remote policy lookup queued; local underwriting active.'
        : isLegacy
          ? 'Server received raw PII (anti-pattern).'
          : 'Server verifies zero-PII schema and evaluates derived tier only.',
      latencyMs: !isOnline ? 0 : 18,
      dataHandled: isLegacy ? 'Full PII Profile' : 'Zero-PII derived vector (~240B)',
    },
    {
      id: 'local_reconstruct',
      title: '5. Client-Side Result Reconstructor',
      description: 'Merges remote rate rules with local exact salary/principal.',
      dependsOn: ['local_financial_math', 'remote_policy_eval'],
      location: 'LOCAL_WORKER',
      reason: !isOnline
        ? 'Using cached/local baseline policies until connection restores.'
        : 'Re-hydrates personalized monthly EMI and borrowing power strictly on device.',
      latencyMs: 1,
      dataHandled: 'Personalized offer schedule + applicant greeting',
    },
  ];

  return {
    policyMode,
    isOnline,
    nodes,
  };
}
