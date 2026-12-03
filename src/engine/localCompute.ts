import type {
  ApplicantProfile,
  ClassificationReport,
  LocalFinancialMetrics,
  MinimizedWirePayload,
  WiretapComparison,
} from '../types/shadow';

/**
 * Generates an unlinkable SHA-256 blinded commitment in the browser
 * using WebCrypto (with a deterministic fallback for non-browser test runners).
 */
export async function computeBlindedCommitment(input: string): Promise<string> {
  const globalCrypto = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;
  if (globalCrypto?.subtle) {
    const encoded = new TextEncoder().encode(input);
    const digest = await globalCrypto.subtle.digest('SHA-256', encoded);
    const hex = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    return `zt_${hex.slice(0, 24)}`;
  }

  // Deterministic non-cryptographic fallback only when WebCrypto is absent
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `zt_${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

function getIncomeBand(annualIncome: number): LocalFinancialMetrics['incomeBand'] {
  if (annualIncome < 45000) return 'T1_UNDER_45K';
  if (annualIncome < 85000) return 'T2_45K_85K';
  if (annualIncome < 125000) return 'T3_85K_125K';
  if (annualIncome < 180000) return 'T4_125K_180K';
  return 'T5_180K_PLUS';
}

function getDtiBucket(dtiRatio: number): LocalFinancialMetrics['dtiBucket'] {
  if (dtiRatio < 0.2) return 'LOW_UNDER_20';
  if (dtiRatio < 0.35) return 'MODERATE_20_35';
  if (dtiRatio < 0.45) return 'ELEVATED_35_45';
  return 'HIGH_OVER_45';
}

function getCreditBand(score: number): LocalFinancialMetrics['creditBand'] {
  if (score < 620) return 'SUBPRIME';
  if (score < 680) return 'NEAR_PRIME';
  if (score < 740) return 'PRIME';
  return 'SUPER_PRIME';
}

function getAmountBand(amount: number): LocalFinancialMetrics['amountBand'] {
  if (amount < 10000) return 'SMALL_UNDER_10K';
  if (amount < 30000) return 'MEDIUM_10K_30K';
  if (amount < 75000) return 'LARGE_30K_75K';
  return 'JUMBO_OVER_75K';
}

function estimateEffectiveTaxRate(annualIncome: number): number {
  if (annualIncome <= 25000) return 0.1;
  if (annualIncome <= 60000) return 0.16;
  if (annualIncome <= 110000) return 0.22;
  if (annualIncome <= 190000) return 0.27;
  return 0.32;
}

/**
 * Executes sensitive financial computations strictly inside the browser.
 * Exact salary, debt, liquid savings, credit score, and SSN never exit this layer.
 */
export function computeLocalFinancialMetrics(
  profile: ApplicantProfile,
  classification: ClassificationReport
): LocalFinancialMetrics {
  const safeAnnual = Math.max(profile.annualIncome, 1);
  const monthlyGrossIncome = safeAnnual / 12;
  const dtiRatio = Math.min(2, Math.max(0, profile.monthlyDebt / monthlyGrossIncome));
  const estimatedTaxRate = estimateEffectiveTaxRate(safeAnnual);
  const monthlyNet = monthlyGrossIncome * (1 - estimatedTaxRate);
  const monthlyDisposable = Math.round(monthlyNet - profile.monthlyDebt);
  const savingsRunwayMonths =
    profile.monthlyDebt > 0
      ? Number((profile.liquidSavings / Math.max(profile.monthlyDebt, 800)).toFixed(1))
      : Number((profile.liquidSavings / 1500).toFixed(1));

  // Composite local health score (0-100)
  const creditComponent = Math.min(40, Math.max(0, ((profile.creditScore - 500) / 350) * 40));
  const dtiComponent = Math.max(0, (1 - Math.min(dtiRatio, 0.7) / 0.7) * 35);
  const runwayComponent = Math.min(25, (savingsRunwayMonths / 6) * 25);
  const localHealthScore = Math.round(creditComponent + dtiComponent + runwayComponent);

  const hasMedicalContextFlag =
    profile.loanPurpose === 'medical' ||
    classification.unstructuredEntities.some((e) => e.entityType === 'MEDICAL_TERM');

  const cleanZip = profile.zipCode.replace(/\D/g, '');
  const regionPrefix = cleanZip.length >= 2 ? `${cleanZip.slice(0, 2)}xxx` : '00xxx';

  return {
    dtiRatio: Number(dtiRatio.toFixed(3)),
    monthlyGrossIncome: Math.round(monthlyGrossIncome),
    monthlyDisposable,
    savingsRunwayMonths,
    estimatedTaxRate,
    localHealthScore,
    incomeBand: getIncomeBand(profile.annualIncome),
    dtiBucket: getDtiBucket(dtiRatio),
    creditBand: getCreditBand(profile.creditScore),
    amountBand: getAmountBand(profile.requestedAmount),
    regionPrefix,
    hasMedicalContextFlag,
  };
}

function getLocalHealthTier(score: number): 'A' | 'B' | 'C' | 'D' {
  if (score >= 80) return 'A';
  if (score >= 62) return 'B';
  if (score >= 42) return 'C';
  return 'D';
}

/**
 * Projects full ApplicantProfile + LocalFinancialMetrics into a minimal,
 * zero-PII derived representation safe for remote server policy evaluation.
 */
export async function buildMinimizedPayload(
  profile: ApplicantProfile,
  classification: ClassificationReport,
  metrics: LocalFinancialMetrics,
  salt = 'datashadow-session'
): Promise<MinimizedWirePayload> {
  const commitmentSeed = `${salt}:${profile.ssn}:${profile.fullName}:${profile.dateOfBirth}`;
  const sessionCommitment = await computeBlindedCommitment(commitmentSeed);

  return {
    protocol: 'datashadow-zt-v1',
    sessionCommitment,
    derivedFeatures: {
      incomeBand: metrics.incomeBand,
      dtiBucket: metrics.dtiBucket,
      creditBand: metrics.creditBand,
      amountBand: metrics.amountBand,
      regionPrefix: metrics.regionPrefix,
      loanPurpose: profile.loanPurpose,
      termMonths: profile.termMonths,
      hasMedicalContextFlag: metrics.hasMedicalContextFlag,
      localHealthTier: getLocalHealthTier(metrics.localHealthScore),
    },
    blockedFieldsCount: classification.criticalCount,
    transformedFieldsCount: classification.quasiCount,
  };
}

/**
 * Generates an exact byte-level comparison between what a traditional centralized
 * web app would transmit vs. DataShadow's actual wire payload.
 */
export function buildWiretapComparison(
  profile: ApplicantProfile,
  classification: ClassificationReport,
  minimizedPayload: MinimizedWirePayload,
  workerComputeMs: number,
  isLegacySim: boolean
): WiretapComparison {
  const traditionalPayload: Record<string, unknown> = {
    fullName: profile.fullName,
    email: profile.email,
    phone: profile.phone,
    ssn: profile.ssn,
    dateOfBirth: profile.dateOfBirth,
    zipCode: profile.zipCode,
    annualIncome: profile.annualIncome,
    monthlyDebt: profile.monthlyDebt,
    liquidSavings: profile.liquidSavings,
    creditScore: profile.creditScore,
    requestedAmount: profile.requestedAmount,
    loanPurpose: profile.loanPurpose,
    termMonths: profile.termMonths,
    hardshipNotes: profile.hardshipNotes,
  };

  const traditionalBytes = new TextEncoder().encode(JSON.stringify(traditionalPayload)).length;
  const traditionalPiiFieldsExposed =
    classification.criticalCount + classification.quasiCount;

  const actualWirePayload = isLegacySim ? traditionalPayload : minimizedPayload;
  const actualWireBytes = new TextEncoder().encode(JSON.stringify(actualWirePayload)).length;
  const actualPiiFieldsExposed = isLegacySim ? traditionalPiiFieldsExposed : 0;

  const reduction =
    traditionalBytes > 0
      ? Math.max(0, Math.round(((traditionalBytes - actualWireBytes) / traditionalBytes) * 100))
      : 0;

  return {
    traditionalPayload,
    traditionalBytes,
    traditionalPiiFieldsExposed,
    actualWirePayload,
    actualWireBytes,
    actualPiiFieldsExposed,
    dataMinimizationPercent: isLegacySim ? 0 : reduction,
    workerComputeMs,
  };
}
