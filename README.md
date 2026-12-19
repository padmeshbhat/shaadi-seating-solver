# Shaadi Seating Solver

A serverless constraint-optimization web application that solves 400-guest Indian winter wedding seating plans in seconds—and handles last-minute RSVPs at 98% hall capacity with minimal guest disruption.

**Live Demo:** https://shaadi-seating-solver-fbznjm.amplify.app

---

## The Problem

Planning seating for a 400-guest winter wedding is a tightly coupled combinatorial puzzle:
- **Thermal comfort:** Elderly guests and high-priority family members cannot be placed near cold, draughty entrance doors (`DRAUGHTY_EXIT`).
- **Hard constraints:** Every table has a fixed capacity (10 seats), wheelchair-using guests require accessible tables, and feuding relatives must never share a table.
- **Last-minute chaos:** When a late RSVP arrives the night before (e.g., an 8-person wheelchair-using family with an active feud), re-solving from scratch reshuffles dozens of already-printed table cards.

## The Solution

Shaadi Seating Solver runs a **parallel Simulated Annealing optimization pipeline on AWS Step Functions & Lambda**. On initial solves, three competing heuristic strategies (`WARMTH_FIRST`, `CONFLICT_FIRST`, `BALANCED`) race concurrently and the highest-scoring conflict-free plan is persisted to DynamoDB. On late RSVPs, a **minimal-disruption inertia penalty** (`movePenaltyPerGuest`) locks existing tables in place, rippling only 2–4 tables while keeping ~90% of the hall untouched.

---

## AWS Serverless Architecture

```mermaid
flowchart LR
    UI["React + Vite Floor Plan\n(AWS Amplify)"] -->|HTTPS JSON| APIGW["API Gateway\n(HTTP API)"]
    APIGW --> API["Lambda: shaadi-api\n(Node.js 22.x)"]
    API -->|GET /plans, DELETE /plans| DDB[("Amazon DynamoDB\nShaadiSeatingPlans")]
    API -->|POST /solve| SFN["AWS Step Functions\nShaadiSeatingWorkflow"]

    subgraph Pipeline["Step Functions Standard Workflow"]
        direction TB
        VAL["Lambda: shaadi-validate\nFeasibility Check"] --> CHK{"Feasible?"}
        CHK -->|No| FAIL["Return 422 Errors"]
        CHK -->|Yes| MAP["Map State (MaxConcurrency: 3)"]
        MAP --> W1["shaadi-solve-worker\nWARMTH_FIRST"]
        MAP --> W2["shaadi-solve-worker\nCONFLICT_FIRST"]
        MAP --> W3["shaadi-solve-worker\nBALANCED"]
        W1 --> RANK["Lambda: shaadi-rank-and-save\nRank + Late-RSVP Diff"]
        W2 --> RANK
        W3 --> RANK
    end

    RANK -->|Write V#0001, V#0002...| DDB
```

### AWS Services Used
- **AWS Amplify Hosting:** Builds and serves the Vite + React monorepo (`frontend/`).
- **Amazon API Gateway (HTTP API):** Routes `/demo`, `/solve`, and `/plans/{weddingId}` with CORS enabled.
- **AWS Lambda (Node.js 22.x):** Four focused functions (`shaadi-api`, `shaadi-validate`, `shaadi-solve-worker`, `shaadi-rank-and-save`).
- **AWS Step Functions (Standard Workflow):** Orchestrates feasibility validation, 3-way parallel strategy fan-out (`Map` state), and ranking.
- **Amazon DynamoDB:** Stores immutable plan snapshots (`weddingId` partition key, `versionKey` sort key `V#0001`, `V#0002`, ...) for live Before/After version switching.

---

## Key Features

- **5 × 8 Thermal-Zone Hall Map:** Visualizes 40 tables across `WARM_INDOOR` (Stage & Heaters), `SEMI_COVERED`, and `DRAUGHTY_EXIT` zones with live occupancy bars, wheelchair (`♿`) and DJ (`🎵`) indicators, and instant family search.
- **Zero Hard-Conflict Guarantee:** Enforces table capacity, wheelchair accessibility, elderly thermal safety, and mutual feud separation before ranking soft warmth/proximity scores.
- **Parallel Strategy Competition:** Races 3 Simulated Annealing workers simultaneously in AWS Lambda and displays the live score, warmth match %, and solve latency scoreboard.
- **Late-RSVP Minimal-Disruption Diff:** Injects the +8 Verma Family (wheelchair + elderly + feud) at 98% occupancy (392/400 seats), highlights only modified tables in yellow, and prints exact `From → To` table moves.
- **DynamoDB Version History:** Toggle seamlessly between `Plan v1` (384 guests) and `Plan v2` (392 guests) persisted in the cloud.

---

## API Endpoints

| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/demo` | Returns the 40-table, 89-family (384-guest) winter wedding + Verma Late RSVP sample. |
| `POST` | `/solve` | Executes `ShaadiSeatingWorkflow` via Step Functions, ranks 3 parallel runs, and saves a new DynamoDB version. |
| `GET` | `/plans/{weddingId}` | Lists all saved plan versions for a wedding from DynamoDB. |
| `DELETE` | `/plans/{weddingId}` | Clears saved plan history for a clean demo reset. |

---

## Project Structure

```text
shaadi-seating-solver/
├── backend/
│   ├── package.json
│   └── src/
│       ├── data/demoWedding.js            # 40-table, 89-family dataset + Verma Late RSVP
│       ├── solver/
│       │   ├── evaluator.js               # Hard constraint & soft thermal/proximity scorer
│       │   ├── optimizer.js               # Simulated Annealing + minimal-disruption inertia
│       │   └── diffEngine.js              # Before/After table move & untouched-table diff
│       └── lambdas/
│           ├── validateHandler.js         # Step Functions State 1: Feasibility check
│           ├── solveWorkerHandler.js      # Step Functions State 3: Parallel strategy worker
│           ├── rankAndSaveHandler.js      # Step Functions State 4: Winner selection + DynamoDB
│           └── apiHandler.js              # API Gateway HTTP router + Step Functions trigger
├── frontend/
│   └── src/
│       ├── api.js                         # AWS API Gateway HTTP client
│       ├── App.jsx                        # Control bar, KPIs, diff report, history switcher
│       ├── App.css                        # 5x8 thermal floor plan & yellow diff highlights
│       └── components/HallMap.jsx         # Interactive thermal-zone hall map
└── infra/
    └── step-functions-workflow.json       # Amazon States Language (ASL) workflow definition
```

---

## Running Locally

```bash
# 1. Start the React frontend (connects to live AWS API Gateway)
cd frontend
npm install
echo "VITE_API_BASE_URL=[https://f3bbvg59h6.execute-api.ap-southeast-2.amazonaws.com](https://f3bbvg59h6.execute-api.ap-southeast-2.amazonaws.com)" > .env
npm run dev
```