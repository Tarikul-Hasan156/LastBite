# Marketplace workflows

[System overview](../README.md#system-architecture)

## Reservation and pickup

```mermaid
flowchart TD
  A[Choose portions] --> B{Stock available?}
  B -->|No| C[Update selection]
  B -->|Yes| D[Reserve stock and issue ticket]
  D --> E[Seller checks QR or OTP]
  E -->|Verified| F[Confirm handover]
  D -->|Eligible cancellation| G[Restore stock]
```

## Assessment pipeline

```mermaid
flowchart TD
  A[Seller selects produce] --> B[Save draft and ordered images]
  B --> C[Go API records pending assessment]
  C --> D[Redis / Asynq]
  D --> E[Worker reads stored full-size cover]
  E --> F[Private FastAPI CPU inference]
  F --> G{Still current?}
  G -->|Yes| H[Persist result in MySQL]
  G -->|No| I[Suppress stale result]
  H --> J[Seller reviews and publishes]
  J --> K[Eligible public report]
```

The worker checks the assessment identity again before saving. Changing the cover invalidates the previous result. Migration 25 adds the produce declaration and an explicit publication grant; older assessments stay private.
