import type {
  ApplicantProfile,
  LocalFinancialMetrics,
  ReconstructedOffer,
  ReconstructedResult,
  RemotePolicyOffer,
  RemotePolicyResponse,
} from '../types/shadow';

/**
 * Standard amortized monthly payment formula computed strictly on the client
 * using the user's exact requestedAmount and the server's rate policy.
 */
export function calculateMonthlyPayment(
  principal: number,
  annualAprPercent: number,
  termMonths: number
): number {
  if (principal <= 0 || termMonths <= 0) return 0;
  const monthlyRate = annualAprPercent / 100 / 12;
  if (monthlyRate === 0) return Math.round(principal / termMonths);
  const factor = Math.pow(1 + monthlyRate, termMonths);
  const payment = (principal * monthlyRate * factor) / (factor - 1);
  return Math.round(payment);
}

/**
 * Fallback policy rules cached locally in browser memory for offline/restricted
 * connectivity mode so users stay productive without leaking or blocking.
 */
export function getOfflineFallbackOffers(metrics: LocalFinancialMetrics): RemotePolicyOffer[] {
  const baseApr =
    metrics.creditBand === 'SUPER_PRIME'
      ? 6.9
      : metrics.creditBand === 'PRIME'
        ? 9.4
        : metrics.creditBand === 'NEAR_PRIME'
          ? 13.8
          : 19.5;

  return [
    {
      programId: 'offline-local-baseline',
      lenderCode: 'LOCAL_CACHE_V1',
      programName: 'Offline Pre-Qualification Estimate',
      aprPercent: baseApr,
      maxAllowedDti: 0.43,
      originationFeePercent: 1.5,
      maxRecommendedPrincipal: 50000,
      underwritingNote:
        'Computed offline using locally cached rate tables. Remote lender quotes queued for sync.',
    },
  ];
}

/**
 * Reconstructs personalized financial offers inside the browser by combining
 * the server's zero-PII policy rules with the user's private local numbers.
 */
export function reconstructPersonalizedResult(
  profile: ApplicantProfile,
  localMetrics: LocalFinancialMetrics,
  remoteResponse: RemotePolicyResponse | null,
  auditProofHash: string
): ReconstructedResult {
  const queuedOffline = remoteResponse === null;
  const sourceOffers = remoteResponse?.offers ?? getOfflineFallbackOffers(localMetrics);

  const offers: ReconstructedOffer[] = sourceOffers.map((policy) => {
    const monthlyPayment = calculateMonthlyPayment(
      profile.requestedAmount,
      policy.aprPercent,
      profile.termMonths
    );
    const totalPaid = monthlyPayment * profile.termMonths;
    const totalInterest = Math.max(0, totalPaid - profile.requestedAmount);

    // Compute exact personalized borrowing ceiling using user's actual local income & debt
    const maxAllowedTotalDebt = localMetrics.monthlyGrossIncome * policy.maxAllowedDti;
    const remainingMonthlyCapacity = Math.max(0, maxAllowedTotalDebt - profile.monthlyDebt);
    const monthlyRate = policy.aprPercent / 100 / 12;
    const factor = Math.pow(1 + monthlyRate, profile.termMonths);
    const rawCapacityPrincipal =
      monthlyRate > 0
        ? (remainingMonthlyCapacity * (factor - 1)) / (monthlyRate * factor)
        : remainingMonthlyCapacity * profile.termMonths;

    const personalizedMaxBorrowingPower = Math.min(
      policy.maxRecommendedPrincipal,
      Math.max(0, Math.round(rawCapacityPrincipal / 100) * 100)
    );

    const postLoanDti =
      (profile.monthlyDebt + monthlyPayment) / Math.max(localMetrics.monthlyGrossIncome, 1);

    const localAffordabilityVerdict: ReconstructedOffer['localAffordabilityVerdict'] =
      postLoanDti <= 0.36
        ? 'COMFORTABLE'
        : postLoanDti <= policy.maxAllowedDti
          ? 'STRETCH'
          : 'OVER_LIMIT';

    return {
      ...policy,
      personalizedMonthlyPayment: monthlyPayment,
      personalizedTotalInterest: totalInterest,
      personalizedMaxBorrowingPower,
      localAffordabilityVerdict,
    };
  });

  const firstName = profile.fullName.trim().split(/\s+/)[0] || 'Applicant';
  const bestOffer = offers[0];
  const summaryHeadline = queuedOffline
    ? `${firstName}, your local financial engine completed offline (${localMetrics.localHealthScore}/100 health). Remote lender sync is queued.`
    : `${firstName}, ${offers.length} zero-trust offer(s) reconstructed locally starting at ${bestOffer?.aprPercent.toFixed(2)}% APR ($${bestOffer?.personalizedMonthlyPayment.toLocaleString()}/mo).`;

  return {
    applicantGreetingName: firstName,
    localMetrics,
    offers,
    summaryHeadline,
    syncedFromServer: !queuedOffline,
    queuedOffline,
    auditProofHash,
  };
}
