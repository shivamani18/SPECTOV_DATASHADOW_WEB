export type SensitivityLevel = 'CRITICAL_PII' | 'QUASI_IDENTIFIER' | 'PUBLIC_SAFE';

export type PrivacyPolicyMode = 'zero-trust' | 'balanced' | 'legacy-sim';

export type ExecutionLocation =
  | 'LOCAL_WORKER'
  | 'DERIVED_REMOTE'
  | 'REMOTE_DIRECT'
  | 'QUEUED_OFFLINE';

export interface ApplicantProfile {
  fullName: string;
  email: string;
  phone: string;
  ssn: string;
  dateOfBirth: string;
  zipCode: string;
  annualIncome: number;
  monthlyDebt: number;
  liquidSavings: number;
  creditScore: number;
  requestedAmount: number;
  loanPurpose: 'debt_consolidation' | 'home_improvement' | 'medical' | 'business' | 'education';
  termMonths: 24 | 36 | 48 | 60;
  hardshipNotes: string;
}

export interface DetectedSpan {
  entityType:
    | 'SSN'
    | 'CREDIT_CARD'
    | 'EMAIL'
    | 'PHONE'
    | 'ACCOUNT_ID'
    | 'MEDICAL_TERM'
    | 'CURRENCY_DETAIL';
  text: string;
  masked: string;
  start: number;
  end: number;
  confidence: number;
  reason: string;
}

export interface FieldClassification {
  field: keyof ApplicantProfile;
  label: string;
  level: SensitivityLevel;
  confidence: number;
  reason: string;
  routeDecision: 'STAY_LOCAL' | 'TRANSFORM_AND_MINIMIZE' | 'TRANSMIT_DIRECT';
  detectedEntities: DetectedSpan[];
}

export interface ClassificationReport {
  fields: Record<keyof ApplicantProfile, FieldClassification>;
  criticalCount: number;
  quasiCount: number;
  safeCount: number;
  unstructuredEntities: DetectedSpan[];
  redactedNotesPreview: string;
}

export interface LocalFinancialMetrics {
  dtiRatio: number;
  monthlyGrossIncome: number;
  monthlyDisposable: number;
  savingsRunwayMonths: number;
  estimatedTaxRate: number;
  localHealthScore: number;
  incomeBand: 'T1_UNDER_45K' | 'T2_45K_85K' | 'T3_85K_125K' | 'T4_125K_180K' | 'T5_180K_PLUS';
  dtiBucket: 'LOW_UNDER_20' | 'MODERATE_20_35' | 'ELEVATED_35_45' | 'HIGH_OVER_45';
  creditBand: 'SUBPRIME' | 'NEAR_PRIME' | 'PRIME' | 'SUPER_PRIME';
  amountBand: 'SMALL_UNDER_10K' | 'MEDIUM_10K_30K' | 'LARGE_30K_75K' | 'JUMBO_OVER_75K';
  regionPrefix: string;
  hasMedicalContextFlag: boolean;
}

export interface MinimizedWirePayload {
  protocol: 'datashadow-zt-v1';
  sessionCommitment: string;
  derivedFeatures: {
    incomeBand: LocalFinancialMetrics['incomeBand'];
    dtiBucket: LocalFinancialMetrics['dtiBucket'];
    creditBand: LocalFinancialMetrics['creditBand'];
    amountBand: LocalFinancialMetrics['amountBand'];
    regionPrefix: string;
    loanPurpose: ApplicantProfile['loanPurpose'];
    termMonths: ApplicantProfile['termMonths'];
    hasMedicalContextFlag: boolean;
    localHealthTier: 'A' | 'B' | 'C' | 'D';
  };
  blockedFieldsCount: number;
  transformedFieldsCount: number;
}

export interface ExecutionNode {
  id: string;
  title: string;
  description: string;
  dependsOn: string[];
  location: ExecutionLocation;
  reason: string;
  latencyMs: number;
  dataHandled: string;
}

export interface ExecutionPlan {
  policyMode: PrivacyPolicyMode;
  isOnline: boolean;
  nodes: ExecutionNode[];
}

export interface RemotePolicyOffer {
  programId: string;
  lenderCode: string;
  programName: string;
  aprPercent: number;
  maxAllowedDti: number;
  originationFeePercent: number;
  maxRecommendedPrincipal: number;
  underwritingNote: string;
}

export interface RemotePolicyResponse {
  requestId: string;
  sessionCommitment: string;
  serverVerifiedZeroPii: boolean;
  evaluatedAt: string;
  riskTier: string;
  offers: RemotePolicyOffer[];
}

export interface ReconstructedOffer extends RemotePolicyOffer {
  personalizedMonthlyPayment: number;
  personalizedTotalInterest: number;
  personalizedMaxBorrowingPower: number;
  localAffordabilityVerdict: 'COMFORTABLE' | 'STRETCH' | 'OVER_LIMIT';
}

export interface ReconstructedResult {
  applicantGreetingName: string;
  localMetrics: LocalFinancialMetrics;
  offers: ReconstructedOffer[];
  summaryHeadline: string;
  syncedFromServer: boolean;
  queuedOffline: boolean;
  auditProofHash: string;
}

export interface WiretapComparison {
  traditionalPayload: Record<string, unknown>;
  traditionalBytes: number;
  traditionalPiiFieldsExposed: number;
  actualWirePayload: MinimizedWirePayload | Record<string, unknown>;
  actualWireBytes: number;
  actualPiiFieldsExposed: number;
  dataMinimizationPercent: number;
  workerComputeMs: number;
}

export interface ShadowEvaluationSnapshot {
  classification: ClassificationReport;
  plan: ExecutionPlan;
  localMetrics: LocalFinancialMetrics;
  minimizedPayload: MinimizedWirePayload;
  wiretap: WiretapComparison;
  result: ReconstructedResult;
  serverError?: string;
}
