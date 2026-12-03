# DataShadow Web (`SNH-WD-03`) — Complete System Blueprint & Architecture Guide

This document covers every stage of the software engineering lifecycle for **DataShadow Web (`SPECTOV_DATASHOADOW`)**: **Blueprint → Logical & Local-vs-Remote Diagrams → Component Breakdown → Physical Implementation → Real-Time Use Case → Deployment**.

---

## 1. System Blueprint (High-Level Design)

### 1.1 Problem & Design Goal
Traditional web applications collect raw Personal Identifiable Information (`SSN`, `fullName`, `email`, `phone`, `exact salary`, `free-text medical/financial notes`) and ship the entire payload to a centralized server simply because business logic lives on the backend.

**DataShadow Web** flips that trust boundary:
- **Zero raw PII leaves the browser** under normal (`Zero-Trust` / `Balanced`) operation.
- Sensitive classification, exact financial math, and result personalization execute inside an isolated **Browser Web Worker**.
- The backend receives **only k-anonymous derived tiers** and an **unlinkable WebCrypto SHA-256 blinded commitment**, and actively enforces a **Server-Side Zero-Trust Firewall** that rejects raw PII.

### 1.2 Trust Boundary & Threat Model
| Boundary | What Lives Here | Security Guarantee |
| :--- | :--- | :--- |
| **Zone A: Browser UI (`App.tsx`)** | Form state, user input, X-Ray inspector, reconstructed offers | Displays personalized results; never sends raw form JSON when Zero-Trust is active. |
| **Zone B: Isolated Web Worker (`shadowWorker.ts`)** | `classifier.ts`, `localCompute.ts`, `planner.ts`, WebCrypto SHA-256 | Off-main-thread execution; raw PII is sanitized before any network object is returned. |
| **Zone C: Network Egress (`/api/evaluate-zero-trust`)** | `MinimizedWirePayload` (`~250–320B`, 0 PII fields) | Only coarse bands (`incomeBand`, `dtiBucket`, `creditBand`, `regionPrefix`) + commitment hash cross the wire. |
| **Zone D: Zero-Trust Backend (`zeroTrustGuard.mjs`)** | Schema validator + anonymized lender rate tables | Rejects any payload containing forbidden PII keys or raw SSN/email patterns (`HTTP 400 ZERO_TRUST_VIOLATION`). |

### 1.3 API Contract
- `GET /api/health` → `200 { status: "ok", mode: "zero-trust-enforced" }`
- `POST /api/evaluate-zero-trust`
  - **Accepted Body (`datashadow-zt-v1`)**: `{ protocol, sessionCommitment, derivedFeatures: { incomeBand, dtiBucket, creditBand, amountBand, regionPrefix, loanPurpose, termMonths, hasMedicalContextFlag, localHealthTier }, blockedFieldsCount, transformedFieldsCount }`
  - **Rejected Body**: Any payload containing raw PII keys (`ssn`, `fullName`, `email`, `phone`, `annualIncome`, `hardshipNotes`, etc.) or raw SSN/email regex matches → `400 { error: "ZERO_TRUST_VIOLATION: ...", serverVerifiedZeroPii: false }`

---

## 2. Logical & Local-vs-Remote Diagrams

### 2.1 Logical & Trust-Boundary Diagram

```mermaid
flowchart TB
    subgraph Browser["Client Device (Trusted Local Zone)"]
        UI["FinTrust Application UI<br/>(src/App.tsx)"]
        subgraph Worker["Isolated Web Worker (src/workers/shadowWorker.ts)"]
            CL["1. Sensitivity Classifier<br/>(src/engine/classifier.ts)"]
            LC["2. Local Financial Engine<br/>(src/engine/localCompute.ts)"]
            KM["3. k-Anon Minimizer + SHA-256 Blinding<br/>(WebCrypto SubtleCrypto)"]
            PL["4. Split-Execution DAG Planner<br/>(src/engine/planner.ts)"]
        end
        RC["5. Client-Side Reconstructor<br/>(src/engine/reconstructor.ts)"]
        XR["DataShadow X-Ray Inspector<br/>(Wiretap Diff + DAG + PII Highlighter)"]
    end

    subgraph Network["Untrusted Network Wire (~280 Bytes, 0 PII)"]
        WIRE["MinimizedWirePayload<br/>(datashadow-zt-v1)"]
    end

    subgraph Cloud["Node.js Zero-Trust Server (server/)"]
        ZG["Zero-Trust Boundary Guard<br/>(server/zeroTrustGuard.mjs)"]
        PE["Anonymized Policy Engine<br/>(Rate Tables by Tier)"]
    end

    UI --> CL
    CL --> LC
    LC --> KM
    CL --> PL
    KM --> WIRE
    WIRE -->|Online| ZG
    ZG -->|Valid Zero-PII| PE
    PE -->|Generic Rate Policies| RC
    LC -->|Exact Private Income/Debt| RC
    PL -.->|Offline Fallback| RC
    RC --> UI
    PL --> XR
    KM --> XR
```

### 2.2 Sequence Diagram (Online Zero-Trust Flow vs. Offline Mode)

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant UI as React UI (App.tsx)
    participant Worker as Web Worker (shadowWorker.ts)
    participant Server as Node API (zeroTrustGuard.mjs)

    User->>UI: Enters SSN, Income, Credit Score & Medical Notes
    UI->>Worker: postMessage(profile, policyMode, isOnline)
    Worker->>Worker: Classify PII/PHI + Luhn card check
    Worker->>Worker: Compute exact DTI, tax rate & health score locally
    Worker->>Worker: Generalize quasi-IDs & hash SHA-256 commitment
    Worker-->>UI: classification, localMetrics, minimizedPayload, wiretapDiff

    alt Online Mode
        UI->>Server: POST /api/evaluate-zero-trust (0 PII fields)
        Server->>Server: assertZeroTrustPayload() checks keys & regex
        Server-->>UI: 200 OK (Generic APR & Max DTI policy rules)
    else Restricted / Offline Mode
        UI->>UI: Skip network; load getOfflineFallbackOffers()
    end

    UI->>UI: reconstructPersonalizedResult() merges rules + private salary
    UI-->>User: Displays exact monthly EMI & X-Ray Wiretap Proof
```

---

## 3. Component Breakdown

| Component | File Path | Input | Core Responsibility | Output |
| :--- | :--- | :--- | :--- | :--- |
| **Sensitive-Data Classifier** | `src/engine/classifier.ts` | `ApplicantProfile` | Hybrid regex + Luhn checksum + contextual PHI/PII scanner over fields and unstructured narrative text | `ClassificationReport` (`CRITICAL_PII`, `QUASI_IDENTIFIER`, `PUBLIC_SAFE`, redaction spans) |
| **Local Financial & k-Anon Minimizer** | `src/engine/localCompute.ts` | `ApplicantProfile`, `ClassificationReport` | Exact DTI/tax/runway math + bucketization (`T1`–`T5`, `regionPrefix`) + WebCrypto SHA-256 blinding | `LocalFinancialMetrics`, `MinimizedWirePayload`, `WiretapComparison` |
| **Split-Execution DAG Planner** | `src/engine/planner.ts` | `ClassificationReport`, `policyMode`, `isOnline` | Assigns each computation node to `LOCAL_WORKER`, `DERIVED_REMOTE`, `QUEUED_OFFLINE`, or `REMOTE_DIRECT` | `ExecutionPlan` (5-node DAG with rationale & latency) |
| **Web Worker Runtime** | `src/workers/shadowWorker.ts` & `src/engine/workerClient.ts` | `WorkerPrepareRequest` | Runs classification, local math, and blinding off the main browser thread | `WorkerPrepareResponse` |
| **Client-Side Reconstructor** | `src/engine/reconstructor.ts` | `ApplicantProfile`, `LocalFinancialMetrics`, `RemotePolicyResponse \| null` | Computes exact amortized EMI, total interest, borrowing ceiling, and offline fallback offers | `ReconstructedResult` |
| **Zero-Trust Server & Guard** | `server/index.mjs` & `server/zeroTrustGuard.mjs` | HTTP JSON (`datashadow-zt-v1`) | Enforces zero-PII schema at API boundary (`HTTP 400` on leaks) and evaluates anonymized lender policies | `RemotePolicyResponse` + static `dist/` hosting |
| **DataShadow X-Ray Inspector** | `src/components/WiretapInspector.tsx`, `ExecutionDagView.tsx` | `ShadowEvaluationSnapshot` | Live Wiretap JSON/byte diff, DAG visualization, inline PII entity highlighter, and live firewall leak probe | Interactive X-Ray split drawer |

---

## 4. Physical Implementation & Tech Stack

- **Frontend:** React 18, TypeScript (strict mode), Vite 6, Tailwind CSS, Lucide icons
- **In-Browser Isolation & Crypto:** HTML5 Web Workers (`module` format), WebCrypto API (`crypto.subtle.digest('SHA-256')`)
- **Backend:** Zero-dependency Node.js 22 HTTP server (`node:http`, `node:fs`) serving both `/api/*` and compiled `dist/` via `--serve-static`
- **Verification:** Vitest unit & integration test suite (`tests/datashadow.test.ts`), TypeScript compiler (`tsc --noEmit`)

---

## 5. Real-Time Use Case Walkthrough (**DataShadow FinTrust**)

1. **Select a Persona** (e.g., *Aarav Patel • Medical Relief*): Contains SSN, email, account ID (`ACCT-99821440`), dollar figures (`$14,200`), and medical PHI (`hospital surgery`, `cardiology therapy`) inside free text.
2. **Inspect the X-Ray Wiretap Diff**: Traditional apps transmit ~1 KB+ with 11+ exposed PII/quasi-ID fields. DataShadow sends ~280 bytes with **0 PII fields** and only a boolean `hasMedicalContextFlag: true` (which earns a compassion APR discount without exposing the diagnosis).
3. **Simulate PII Leak**: Click **"Simulate PII Leak"** in the X-Ray panel to verify the live backend rejects raw `ssn`/`email` payloads with `HTTP 400 ZERO_TRUST_VIOLATION`.
4. **Toggle Offline Mode**: Local DTI, health score, and baseline qualification still compute in-browser while remote lender sync queues cleanly.

---

## 6. Deployment Platforms & Guide

Because `npm run start` (`node server/index.mjs --serve-static`) serves both the compiled React frontend and the Zero-Trust Node API from one port (`process.env.PORT` on `0.0.0.0`), the project deploys cleanly as a single Web Service:

### Option A: Render (`render.com` — Recommended Free Tier)
Included file: `render.yaml`
- **Build Command:** `npm install && npm run build`
- **Start Command:** `npm run start`
- **Health Check:** `/api/health`

### Option B: Railway / Fly.io / Any Container Host
Included files: `Dockerfile`, `.dockerignore`
- Multi-stage Node 22 Alpine image compiles `dist/` and runs `node server/index.mjs --serve-static` on port `3001` (or `$PORT`).
