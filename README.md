# DataShadow Web (`SNH-WD-03`) — Zero-Trust Personal Data Architecture

**DataShadow FinTrust & X-Ray Inspector** demonstrates a browser-first Zero-Trust web architecture where sensitive personal data and computations execute inside an isolated browser **Web Worker**, while the server receives only **k-anonymous derived buckets** and a **WebCrypto SHA-256 blinded commitment**.

> For the complete **System Blueprint, Logical & Sequence Diagrams, Component Breakdown, Real-Time Use Case, and Deployment Guide**, see [ARCHITECTURE_BLUEPRINT.md](./ARCHITECTURE_BLUEPRINT.md).

## Architecture

```mermaid
flowchart LR
    U[User Input & Unstructured Notes] --> W[Browser Web Worker]
    W --> C[1. Hybrid PII/PHI Classifier]
    C --> M[2. Local Financial & Tax Engine]
    M --> K[3. k-Anon Minimizer + SHA-256 Blinding]
    K -->|Zero-PII Derived Vector| S[Node Zero-Trust Policy Server]
    S -->|Generic Rate Rules| R[4. Client-Side Result Reconstructor]
    M -->|Exact Private Values| R
    W -.->|Offline / Restricted Mode| R
```

## Key Features
- **Hybrid Client-Side Sensitivity Classifier**: Tags structured fields (`CRITICAL_PII`, `QUASI_IDENTIFIER`, `PUBLIC_SAFE`) and scans free-text notes for SSNs, Luhn-validated payment cards, emails, phone numbers, banking account IDs, currency amounts, and medical PHI terms.
- **Automatic Split-Execution DAG Planner**: Dynamically assigns tasks between `LOCAL_WORKER`, `DERIVED_REMOTE`, `QUEUED_OFFLINE`, and `REMOTE_DIRECT` (in Legacy Leak Simulation mode).
- **Server-Enforced Zero-Trust Boundary**: `/api/evaluate-zero-trust` inspects incoming JSON payloads and rejects any raw PII key or pattern with `400 ZERO_TRUST_VIOLATION`.
- **Restricted Connectivity Resilience**: Toggling **Offline Mode** keeps local underwriting, DTI, tax estimates, and baseline pre-qualification functional in the browser while deferring remote lender policy sync.
- **DataShadow X-Ray Inspector**: Real-time Wiretap Diff (Traditional App vs. DataShadow byte & PII count), Execution DAG view, and live unstructured PII redactor.

## Running Locally

```bash
npm install
npm run dev
```

- Frontend: `http://localhost:5173`
- Zero-Trust API Server: `http://127.0.0.1:3001`

### Production Build & Single-Server Start

```bash
npm run build
npm run start
```

### Verification

```bash
npm run typecheck
npm test
```
