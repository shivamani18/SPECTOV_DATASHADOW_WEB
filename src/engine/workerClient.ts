import type {
  ApplicantProfile,
  PrivacyPolicyMode,
} from '../types/shadow';
import {
  runLocalShadowPipeline,
  type WorkerPrepareRequest,
  type WorkerPrepareResponse,
} from '../workers/shadowWorker';

let sharedWorker: Worker | null = null;
let nextRequestId = 1;
const pending = new Map<number, (res: WorkerPrepareResponse) => void>();

function getWorker(): Worker | null {
  if (typeof window === 'undefined' || typeof Worker === 'undefined') {
    return null;
  }
  if (!sharedWorker) {
    sharedWorker = new Worker(new URL('../workers/shadowWorker.ts', import.meta.url), {
      type: 'module',
    });
    sharedWorker.onmessage = (event: MessageEvent<WorkerPrepareResponse>) => {
      const resolver = pending.get(event.data.requestId);
      if (resolver) {
        pending.delete(event.data.requestId);
        resolver(event.data);
      }
    };
  }
  return sharedWorker;
}

/**
 * Executes sensitive classification, local financial calculations, and data
 * minimization inside an isolated Web Worker when available.
 */
export async function executeShadowWorker(
  profile: ApplicantProfile,
  policyMode: PrivacyPolicyMode,
  isOnline: boolean
): Promise<Omit<WorkerPrepareResponse, 'requestId'>> {
  const worker = getWorker();
  if (!worker) {
    return runLocalShadowPipeline(profile, policyMode, isOnline);
  }

  const requestId = nextRequestId++;
  return new Promise((resolve) => {
    pending.set(requestId, resolve);
    const message: WorkerPrepareRequest = {
      requestId,
      profile,
      policyMode,
      isOnline,
    };
    worker.postMessage(message);
  });
}
