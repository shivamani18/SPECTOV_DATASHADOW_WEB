import { classifyApplicantProfile } from '../engine/classifier';
import {
  buildMinimizedPayload,
  buildWiretapComparison,
  computeLocalFinancialMetrics,
} from '../engine/localCompute';
import { buildExecutionPlan } from '../engine/planner';
import type {
  ApplicantProfile,
  ClassificationReport,
  ExecutionPlan,
  LocalFinancialMetrics,
  MinimizedWirePayload,
  PrivacyPolicyMode,
  WiretapComparison,
} from '../types/shadow';

export interface WorkerPrepareRequest {
  requestId: number;
  profile: ApplicantProfile;
  policyMode: PrivacyPolicyMode;
  isOnline: boolean;
}

export interface WorkerPrepareResponse {
  requestId: number;
  classification: ClassificationReport;
  localMetrics: LocalFinancialMetrics;
  minimizedPayload: MinimizedWirePayload;
  plan: ExecutionPlan;
  wiretap: WiretapComparison;
  workerComputeMs: number;
}

export async function runLocalShadowPipeline(
  profile: ApplicantProfile,
  policyMode: PrivacyPolicyMode,
  isOnline: boolean
): Promise<Omit<WorkerPrepareResponse, 'requestId'>> {
  const start = performance.now();

  const classification = classifyApplicantProfile(profile);
  const localMetrics = computeLocalFinancialMetrics(profile, classification);
  const minimizedPayload = await buildMinimizedPayload(profile, classification, localMetrics);

  const workerComputeMs = Math.max(1, Math.round((performance.now() - start) * 10) / 10);
  const plan = buildExecutionPlan(classification, policyMode, isOnline, workerComputeMs);
  const wiretap = buildWiretapComparison(
    profile,
    classification,
    minimizedPayload,
    workerComputeMs,
    policyMode === 'legacy-sim'
  );

  return {
    classification,
    localMetrics,
    minimizedPayload,
    plan,
    wiretap,
    workerComputeMs,
  };
}

// Register Web Worker message handler only when running inside a Worker context
if (typeof self !== 'undefined' && typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  self.onmessage = async (event: MessageEvent<WorkerPrepareRequest>) => {
    const { requestId, profile, policyMode, isOnline } = event.data;
    const output = await runLocalShadowPipeline(profile, policyMode, isOnline);
    const response: WorkerPrepareResponse = {
      requestId,
      ...output,
    };
    self.postMessage(response);
  };
}
