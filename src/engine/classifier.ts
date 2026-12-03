import type {
  ApplicantProfile,
  ClassificationReport,
  DetectedSpan,
  FieldClassification,
  SensitivityLevel,
} from '../types/shadow';

const SSN_REGEX = /\b\d{3}[-\s]?\d{2}[-\s]?\d{4}\b/g;
const EMAIL_REGEX = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const PHONE_REGEX = /(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b/g;
const CARD_REGEX = /\b(?:\d[ -]*?){13,16}\b/g;
const ACCOUNT_REGEX = /\b(?:ACCT|IBAN|ROUTING|ACC)[-#:\s]*[A-Z0-9]{6,18}\b/gi;
const CURRENCY_REGEX = /\$\s?\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?/g;
const MEDICAL_TERMS_REGEX =
  /\b(?:hospital|surgery|oncology|insulin|diabetes|chemotherapy|clinic|prescription|diagnosis|cardiology|er visit|medical bill|therapy)\b/gi;

/**
 * Validates candidate payment card numbers with the Luhn checksum
 * to avoid false positives on regular long numbers.
 */
export function passesLuhnCheck(rawDigits: string): boolean {
  const digits = rawDigits.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) return false;

  let sum = 0;
  let alternate = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = Number(digits[i]);
    if (alternate) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alternate = !alternate;
  }
  return sum % 10 === 0;
}

function collectRegexSpans(
  text: string,
  regex: RegExp,
  entityType: DetectedSpan['entityType'],
  maskFn: (match: string) => string,
  confidence: number,
  reason: string,
  validator?: (match: string) => boolean
): DetectedSpan[] {
  const spans: DetectedSpan[] = [];
  const cloned = new RegExp(regex.source, regex.flags);
  let match: RegExpExecArray | null;
  while ((match = cloned.exec(text)) !== null) {
    const value = match[0];
    if (validator && !validator(value)) continue;
    spans.push({
      entityType,
      text: value,
      masked: maskFn(value),
      start: match.index,
      end: match.index + value.length,
      confidence,
      reason,
    });
  }
  return spans;
}

/**
 * Runs hybrid rule + contextual NER-style detection over unstructured text.
 * Resolves overlapping spans by prioritizing higher-confidence critical entities.
 */
export function scanUnstructuredText(text: string): DetectedSpan[] {
  if (!text.trim()) return [];

  const candidates: DetectedSpan[] = [
    ...collectRegexSpans(
      text,
      SSN_REGEX,
      'SSN',
      () => '[REDACTED_SSN]',
      0.99,
      'Matches 9-digit government Tax/SSN format'
    ),
    ...collectRegexSpans(
      text,
      CARD_REGEX,
      'CREDIT_CARD',
      (m) => `[REDACTED_CARD_****${m.replace(/\D/g, '').slice(-4)}]`,
      0.98,
      'Passes Luhn payment card checksum',
      passesLuhnCheck
    ),
    ...collectRegexSpans(
      text,
      EMAIL_REGEX,
      'EMAIL',
      () => '[REDACTED_EMAIL]',
      0.99,
      'Direct contact identifier (RFC email pattern)'
    ),
    ...collectRegexSpans(
      text,
      PHONE_REGEX,
      'PHONE',
      () => '[REDACTED_PHONE]',
      0.95,
      'Direct telephone contact identifier'
    ),
    ...collectRegexSpans(
      text,
      ACCOUNT_REGEX,
      'ACCOUNT_ID',
      () => '[REDACTED_ACCOUNT]',
      0.93,
      'Banking or routing account reference'
    ),
    ...collectRegexSpans(
      text,
      MEDICAL_TERMS_REGEX,
      'MEDICAL_TERM',
      () => '[MEDICAL_CONTEXT]',
      0.89,
      'Protected health/medical context indicator (PHI)'
    ),
    ...collectRegexSpans(
      text,
      CURRENCY_REGEX,
      'CURRENCY_DETAIL',
      () => '[AMOUNT_REDACTED]',
      0.86,
      'Exact personal monetary figure inside narrative'
    ),
  ];

  // Sort by start offset, then longest/highest confidence first, and drop overlaps
  candidates.sort((a, b) => a.start - b.start || b.confidence - a.confidence || b.end - a.end);
  const nonOverlapping: DetectedSpan[] = [];
  let cursor = -1;
  for (const span of candidates) {
    if (span.start >= cursor) {
      nonOverlapping.push(span);
      cursor = span.end;
    }
  }
  return nonOverlapping;
}

export function buildRedactedText(text: string, spans: DetectedSpan[]): string {
  if (spans.length === 0) return text;
  let output = '';
  let lastIndex = 0;
  for (const span of spans) {
    output += text.slice(lastIndex, span.start) + span.masked;
    lastIndex = span.end;
  }
  output += text.slice(lastIndex);
  return output;
}

function classifyFieldRule(
  field: keyof ApplicantProfile,
  label: string,
  level: SensitivityLevel,
  confidence: number,
  reason: string,
  detectedEntities: DetectedSpan[] = []
): FieldClassification {
  const routeDecision =
    level === 'CRITICAL_PII'
      ? 'STAY_LOCAL'
      : level === 'QUASI_IDENTIFIER'
        ? 'TRANSFORM_AND_MINIMIZE'
        : 'TRANSMIT_DIRECT';

  return {
    field,
    label,
    level,
    confidence,
    reason,
    routeDecision,
    detectedEntities,
  };
}

/**
 * Classifies every field of an ApplicantProfile into CRITICAL_PII,
 * QUASI_IDENTIFIER, or PUBLIC_SAFE entirely inside the browser.
 */
export function classifyApplicantProfile(profile: ApplicantProfile): ClassificationReport {
  const notesEntities = scanUnstructuredText(profile.hardshipNotes);
  const hasCriticalInNotes = notesEntities.some(
    (s) =>
      s.entityType === 'SSN' ||
      s.entityType === 'CREDIT_CARD' ||
      s.entityType === 'EMAIL' ||
      s.entityType === 'PHONE' ||
      s.entityType === 'ACCOUNT_ID' ||
      s.entityType === 'MEDICAL_TERM'
  );

  const fields: Record<keyof ApplicantProfile, FieldClassification> = {
    fullName: classifyFieldRule(
      'fullName',
      'Full Legal Name',
      'CRITICAL_PII',
      0.99,
      'Direct identity marker; server only needs an ephemeral commitment.'
    ),
    email: classifyFieldRule(
      'email',
      'Email Address',
      'CRITICAL_PII',
      0.99,
      'Direct contact PII; zero underwriting value on server.'
    ),
    phone: classifyFieldRule(
      'phone',
      'Phone Number',
      'CRITICAL_PII',
      0.98,
      'Direct contact PII; retained solely on device.'
    ),
    ssn: classifyFieldRule(
      'ssn',
      'SSN / Tax ID',
      'CRITICAL_PII',
      1.0,
      'Highest-risk identity secret; never leaves browser memory.'
    ),
    dateOfBirth: classifyFieldRule(
      'dateOfBirth',
      'Date of Birth',
      'CRITICAL_PII',
      0.97,
      'Exact DOB enables identity linkage; age eligibility checked locally.'
    ),
    zipCode: classifyFieldRule(
      'zipCode',
      'Postal ZIP Code',
      'QUASI_IDENTIFIER',
      0.91,
      'Truncated to 2-digit regional prefix (k-anonymity) before sync.'
    ),
    annualIncome: classifyFieldRule(
      'annualIncome',
      'Annual Gross Income',
      'QUASI_IDENTIFIER',
      0.94,
      'Exact salary kept local for math; generalized into Income Tier for server.'
    ),
    monthlyDebt: classifyFieldRule(
      'monthlyDebt',
      'Monthly Debt Obligations',
      'QUASI_IDENTIFIER',
      0.93,
      'Exact debt used locally to compute DTI; only DTI bucket sent remotely.'
    ),
    liquidSavings: classifyFieldRule(
      'liquidSavings',
      'Liquid Cash Savings',
      'CRITICAL_PII',
      0.92,
      'Exact asset balance used only for local runway & health scoring.'
    ),
    creditScore: classifyFieldRule(
      'creditScore',
      'Credit Score',
      'QUASI_IDENTIFIER',
      0.95,
      'Exact FICO-style score quantized into coarse Prime/Subprime band.'
    ),
    requestedAmount: classifyFieldRule(
      'requestedAmount',
      'Requested Principal',
      'QUASI_IDENTIFIER',
      0.88,
      'Exact request retained locally; generalized to principal band for policy check.'
    ),
    loanPurpose: classifyFieldRule(
      'loanPurpose',
      'Loan Purpose Category',
      'PUBLIC_SAFE',
      0.96,
      'Non-identifying enum required for lender program eligibility.'
    ),
    termMonths: classifyFieldRule(
      'termMonths',
      'Repayment Term',
      'PUBLIC_SAFE',
      0.97,
      'Standardized duration parameter safe for remote rate lookup.'
    ),
    hardshipNotes: classifyFieldRule(
      'hardshipNotes',
      'Applicant Context Notes',
      hasCriticalInNotes || notesEntities.length > 0 ? 'CRITICAL_PII' : 'QUASI_IDENTIFIER',
      notesEntities.length > 0 ? 0.96 : 0.85,
      notesEntities.length > 0
        ? `Detected ${notesEntities.length} sensitive entity span(s) locally; raw text blocked from wire.`
        : 'Unstructured narrative never leaves device; converted to boolean context flags.',
      notesEntities
    ),
  };

  const values = Object.values(fields);
  return {
    fields,
    criticalCount: values.filter((f) => f.level === 'CRITICAL_PII').length,
    quasiCount: values.filter((f) => f.level === 'QUASI_IDENTIFIER').length,
    safeCount: values.filter((f) => f.level === 'PUBLIC_SAFE').length,
    unstructuredEntities: notesEntities,
    redactedNotesPreview: buildRedactedText(profile.hardshipNotes, notesEntities),
  };
}
