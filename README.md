![LastBite banner with sliced orange on a plate](docs/assets/branding/lastbite-banner.svg)

# LastBite. A Little Less Waste.

LastBite connects people in Bangladesh with nearby businesses that have food left to share or sell. Sellers list portions and pickup times. Consumers reserve what they need and verify collection in person.

![Next.js](https://img.shields.io/badge/Next.js-202020?logo=nextdotjs) ![TypeScript](https://img.shields.io/badge/TypeScript-235997?logo=typescript&logoColor=white) ![Go](https://img.shields.io/badge/Go-006878?logo=go&logoColor=white) ![PyTorch](https://img.shields.io/badge/PyTorch-993814?logo=pytorch&logoColor=white) ![Docker](https://img.shields.io/badge/Docker-17477A?logo=docker&logoColor=white)

[Live interactive demo](https://tarikul-hasan156.github.io/LastBite/) · [Walkthrough source](showcase/) · [Preview](#product-preview) · [Features](#key-features) · [Architecture](#system-architecture) · [ML results](#machine-learning) · [Installation](#local-installation) · [Team](#contributors)

## Product preview

**Seller · Before publication** — the draft shows the result and explains what buyers will see.

![Seller draft assessment excerpt](docs/assets/previews/seller.png)

**Consumer · Food Details** — a published report includes the model score and its limitations.

![Public listing report excerpt](docs/assets/previews/public.png)

<details>
<summary>Mobile · Dark mode warning</summary>

![Rotten prediction and warning on mobile](docs/assets/previews/mobile.png)

</details>

## Problem and solution

A bakery may have ten portions left and only an hour before closing. A listing makes that short window visible. Reservations track the remaining portions, and a pickup ticket connects each reservation to a handover.

## Key features

| Workspace | What you can do |
| --- | --- |
| Consumer | Filter nearby food, save listings, reserve portions, track pickups, review orders and report concerns. |
| Seller | Verify a shop, create free or paid listings, assess supported produce and confirm pickup. |
| Admin | Review seller applications, investigate reports, moderate reviews and inspect account and listing history. |

## How the marketplace works

1. A seller sets the price, portion limit and pickup window.
2. A consumer checks the listing and reserves available stock.
3. The seller verifies the QR ticket or one-time code at pickup. Paid listings settle at pickup.
4. The consumer can review the completed collection. Notifications track updates.

## System architecture

```mermaid
flowchart LR
  Browser --> Caddy --> Web[Next.js] --> API[Go/Gin API]
  API -->|Pending assessment| DB[(MySQL)]
  API --> Images[Stored photos]
  API --> Queue[Redis / Asynq]
  Queue --> Worker[Go worker]
  Worker --> Images
  Worker -->|Validate and persist result| DB
  Worker --> ML[Private FastAPI]
```

[Reservation and assessment workflows](docs/architecture.md)

## Machine learning

For eight supported produce types, the seller checks the cover photo before publishing. A ResNet-18 classifier with a frozen backbone predicts **Fresh** or **Rotten**. A warning does not automatically reject a listing.

| Evaluation | Result |
| --- | --- |
| Primary test accuracy · 462 images | 93.94% |
| Macro F1 / balanced accuracy | 93.90% / 93.80% |
| CPU decision agreement | 528/528 |

Agreement measures matching decisions across runtimes, not accuracy against labels. [Dataset, threshold and limitations](docs/machine-learning.md)

> Visual estimate only. This model cannot determine whether food is safe to eat.

## Technology stack

| Layer | Technologies |
| --- | --- |
| Web | Next.js, React, TypeScript, Tailwind CSS |
| API and jobs | Go, Gin, MySQL, Redis, Asynq |
| Inference | Python, FastAPI, PyTorch, ResNet-18 |
| Local staging | Docker Compose, Caddy |

## Local installation

[Installation guide](docs/installation.md) · Start with a fresh local staging environment using PowerShell 7 and Docker Compose v2. The guarded runner applies migrations through **25**. Open https://localhost:3443 after startup.

### ML model setup

Inference is off by default. With the CPU dependencies installed, run `pwsh -File scripts/setup-ml.ps1` or `sh scripts/setup-ml.sh`, then follow the [private overlay instructions](docs/installation.md#alternative-fresh-installation-with-private-ml). Weights are not in Git.

## Repository structure

[frontend](frontend/) · [backend and migrations](backend/) · [inference](ml-service/) · [deployment](deploy/) · [setup scripts](scripts/) · [guides](docs/)

## Security and privacy

The Go API enforces authentication, role and ownership checks. Keep credentials, verification documents and uploads outside Git. Browsers do not call the inference service. Only eligible published results appear on Food Details.

## Project status and roadmap

Academic project for local staging, not a production service. Next steps: resolve distribution rights, review publication assets and evaluate the classifier on more real-world images.

## Contributors

Developed at **Bangladesh University of Business and Technology (BUBT)**.

**Team Leader:** Md. Tarikul Hasan Dipu

**Team Members:** Sabrina Akter Sadia, Mst. Umama Akther Nova, Nusrat Zaman Munni and Riad Ahamed Sarkar.

**Supervisor:** Shamim Ahmed, Assistant Professor, Department of CSE, BUBT.

## Licensing and attribution

No open-source license has been selected. Third-party software retains its own terms. The [head-only release](https://github.com/Tarikul-Hasan156/LastBite/releases/tag/ml-v1.1.0) excludes ImageNet weights. Setup fetches the official backbone separately. Badges by [Shields.io](https://shields.io/).

Fouzia Risdin, Hafsha Salauddin, Tasniya aziza tufa and Md Jakir Hossain (2026). [AgriFreshNET Freshness and Shelf-Life Image Dataset, v1](https://data.mendeley.com/datasets/42m5tb7yv9/1), [DOI: 10.17632/42m5tb7yv9.1](https://doi.org/10.17632/42m5tb7yv9.1), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). LastBite selected and preprocessed a subset for binary Fresh/Rotten classification, not shelf-life prediction. No endorsement is implied.
