import type { ApplicantProfile } from '../types/shadow';

export interface DemoPersona {
  id: string;
  label: string;
  tagline: string;
  profile: ApplicantProfile;
}

export const DEMO_PERSONAS: DemoPersona[] = [
  {
    id: 'engineer',
    label: 'Maya Chen • Senior Engineer',
    tagline: 'Prime credit, low DTI, includes SSN + card in notes',
    profile: {
      fullName: 'Maya Chen',
      email: 'maya.chen@proton.me',
      phone: '(415) 890-3412',
      ssn: '482-91-7304',
      dateOfBirth: '1993-08-19',
      zipCode: '94107',
      annualIncome: 158000,
      monthlyDebt: 2150,
      liquidSavings: 42000,
      creditScore: 768,
      requestedAmount: 24000,
      loanPurpose: 'home_improvement',
      termMonths: 36,
      hardshipNotes:
        'Consolidating solar contractor invoice ($6,400) paid on Visa 4532 8910 2234 5517. Backup contact maya.alt@gmail.com.',
    },
  },
  {
    id: 'medical',
    label: 'Aarav Patel • Medical Relief',
    tagline: 'Unstructured PHI + surgery context in free text',
    profile: {
      fullName: 'Aarav Patel',
      email: 'aarav.patel@example.org',
      phone: '(646) 512-9981',
      ssn: '619-44-2810',
      dateOfBirth: '1988-02-11',
      zipCode: '10018',
      annualIncome: 92000,
      monthlyDebt: 2450,
      liquidSavings: 11500,
      creditScore: 704,
      requestedAmount: 18500,
      loanPurpose: 'medical',
      termMonths: 48,
      hardshipNotes:
        'Covering out-of-pocket hospital surgery and cardiology therapy bills ($14,200) at Mount Sinai. Direct billing ACCT-99821440.',
    },
  },
  {
    id: 'stretched',
    label: 'Jordan Rivera • High DTI',
    tagline: 'Elevated DTI & near-prime score; tests affordability guard',
    profile: {
      fullName: 'Jordan Rivera',
      email: 'j.rivera94@mail.com',
      phone: '(312) 409-1182',
      ssn: '305-77-1942',
      dateOfBirth: '1996-11-03',
      zipCode: '60611',
      annualIncome: 58000,
      monthlyDebt: 1950,
      liquidSavings: 3400,
      creditScore: 645,
      requestedAmount: 22000,
      loanPurpose: 'debt_consolidation',
      termMonths: 60,
      hardshipNotes:
        'Refinancing high-interest balances. Call (312) 409-1182 after 6pm; SSN on file 305-77-1942.',
    },
  },
];
