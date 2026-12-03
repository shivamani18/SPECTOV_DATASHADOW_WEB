const FORBIDDEN_PII_KEYS = new Set([
  'fullname',
  'name',
  'email',
  'phone',
  'ssn',
  'taxid',
  'dateofbirth',
  'dob',
  'zipcode',
  'annualincome',
  'monthlydebt',
  'liquidsavings',
  'creditscore',
  'hardshipnotes',
]);

const RAW_SSN_PATTERN = /\b\d{3}[-\s]?\d{2}[-\s]?\d{4}\b/;
const RAW_EMAIL_PATTERN = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/;

/**
 * Server-side Zero-Trust boundary guard.
 * Rejects any incoming payload that attempts to transmit raw PII keys or values.
 */
export function assertZeroTrustPayload(payload) {
  if (!payload || typeof payload !== 'object') {
    return { ok: false, reason: 'Payload must be a JSON object.' };
  }

  if (payload.protocol !== 'datashadow-zt-v1') {
    return { ok: false, reason: 'Missing required datashadow-zt-v1 zero-trust protocol header.' };
  }

  const stack = [payload];
  while (stack.length > 0) {
    const current = stack.pop();
    if (!current || typeof current !== 'object') continue;

    for (const [key, value] of Object.entries(current)) {
      if (FORBIDDEN_PII_KEYS.has(key.toLowerCase())) {
        return {
          ok: false,
          reason: `ZERO_TRUST_VIOLATION: Forbidden raw field "${key}" rejected at server boundary.`,
        };
      }
      if (typeof value === 'string') {
        if (RAW_SSN_PATTERN.test(value) || RAW_EMAIL_PATTERN.test(value)) {
          return {
            ok: false,
            reason: `ZERO_TRUST_VIOLATION: Raw PII pattern detected inside "${key}".`,
          };
        }
      } else if (typeof value === 'object' && value !== null) {
        stack.push(value);
      }
    }
  }

  if (!payload.derivedFeatures || typeof payload.derivedFeatures !== 'object') {
    return { ok: false, reason: 'Missing derivedFeatures object.' };
  }

  return { ok: true };
}

/**
 * Evaluates anonymized lender policy tables using ONLY derived tiers & buckets.
 * Never receives exact salary, debt, SSN, name, or free-text notes.
 */
export function evaluateAnonymizedPolicies(payload) {
  const { derivedFeatures, sessionCommitment } = payload;

  const baseAprByCredit = {
    SUPER_PRIME: 6.45,
    PRIME: 8.95,
    NEAR_PRIME: 13.4,
    SUBPRIME: 19.25,
  };

  const dtiSpread = {
    LOW_UNDER_20: -0.45,
    MODERATE_20_35: 0.0,
    ELEVATED_35_45: 1.25,
    HIGH_OVER_45: 2.8,
  };

  const baseApr = baseAprByCredit[derivedFeatures.creditBand] ?? 12.5;
  const spread = dtiSpread[derivedFeatures.dtiBucket] ?? 0.5;
  const termSpread = derivedFeatures.termMonths >= 48 ? 0.45 : 0;
  const medicalDiscount = derivedFeatures.hasMedicalContextFlag ? -0.65 : 0;

  const primaryApr = Number(Math.max(4.99, baseApr + spread + termSpread + medicalDiscount).toFixed(2));
  const flexApr = Number((primaryApr + 1.15).toFixed(2));
  const creditUnionApr = Number(Math.max(4.75, primaryApr - 0.35).toFixed(2));

  const maxPrincipalByIncome = {
    T1_UNDER_45K: 15000,
    T2_45K_85K: 32000,
    T3_85K_125K: 55000,
    T4_125K_180K: 85000,
    T5_180K_PLUS: 120000,
  };

  const cap = maxPrincipalByIncome[derivedFeatures.incomeBand] ?? 25000;

  const offers = [
    {
      programId: 'zt-credit-union-prime',
      lenderCode: 'SHIELD_CU',
      programName: derivedFeatures.hasMedicalContextFlag
        ? 'ShieldCare Compassion Rate Program'
        : 'ShieldUnion Zero-Trust Core Loan',
      aprPercent: creditUnionApr,
      maxAllowedDti: 0.41,
      originationFeePercent: 0.5,
      maxRecommendedPrincipal: cap,
      underwritingNote: derivedFeatures.hasMedicalContextFlag
        ? 'Medical context flag detected locally without sharing PHI; -0.65% compassion rate applied.'
        : `Evaluated strictly from tier ${derivedFeatures.localHealthTier} & ${derivedFeatures.creditBand}.`,
    },
    {
      programId: 'zt-standard-fixed',
      lenderCode: 'VERITAS_ANON',
      programName: 'Veritas Fixed-Term Direct',
      aprPercent: primaryApr,
      maxAllowedDti: 0.44,
      originationFeePercent: 1.0,
      maxRecommendedPrincipal: Math.round(cap * 1.1),
      underwritingNote: 'Deterministic policy match with zero identity linkage.',
    },
    {
      programId: 'zt-flex-high-dti',
      lenderCode: 'AURORA_FLEX',
      programName: 'Aurora Extended Capacity Line',
      aprPercent: flexApr,
      maxAllowedDti: 0.49,
      originationFeePercent: 1.75,
      maxRecommendedPrincipal: Math.round(cap * 1.25),
      underwritingNote: 'Higher DTI tolerance ceiling; exact monthly affordability verified on your device.',
    },
  ];

  return {
    requestId: `req_${Math.random().toString(36).slice(2, 10)}`,
    sessionCommitment,
    serverVerifiedZeroPii: true,
    evaluatedAt: new Date().toISOString(),
    riskTier: `${derivedFeatures.localHealthTier}-${derivedFeatures.creditBand}`,
    offers,
  };
}
