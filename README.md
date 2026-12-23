# AgroDash — AI-Assisted 10-Minute Agri-Supply & Guided Govt. Scheme Platform

> **Artificial Intelligence (AI) • REST APIs • Cloud Computing • Full-Stack Development • Data Management • Real-Time SSE Streaming**

**AgroDash** is an AI-assisted full-stack platform designed for farmers, enabling rapid agricultural supply fulfillment (fertilizers, seeds, bio-pesticides, drip irrigation kits, micronutrients) through a **10-minute delivery workflow** from rural Micro-Hubs, paired with a **Guided Government Scheme Support** system connecting every farmer with a dedicated **Personal Agri-Supervisor**.

---

## System Architecture

```mermaid
flowchart TB
    subgraph Clients["Front-End Web Applications"]
        APP["AgroDash User App (:5185)\n• Farmer Portal (10-Min Store, AI Advisor, Schemes & Chat)\n• Personal Agri-Supervisor Portal (Doc Verification & Live Chat)\n• 10-Min Delivery Rider Portal (Micro-Hub Packing & SLA Timer)"]
        ORG["AgroDash Organisation Website (:5184)\n• Super Admin & Ops Lead ONLY\n• Live 10-Min Fleet Map, Scheme Catalog, Inventory & Cloud/AI Telemetry"]
    end

    subgraph Cloud["Cloud Gateway & Load Balancing"]
        GW["AgroDash Cloud Gateway (:5000)\nRound-Robin / Least-Connections\nHealth Checks + Failover + SSE Streaming"]
    end

    subgraph Cluster["REST & AI API Worker Cluster"]
        N1["Cloud Node 1 (:5001)\n+ AI Agronomist & Scheme Engine\n+ Live EV Rider GPS Telemetry"]
        N2["Cloud Node 2 (:5002)"]
        N3["Cloud Node 3 (:5003)"]
    end

    DB[("SQLite Data Store (WAL Mode)\nserver/data/agrodash.db")]

    APP -->|/api & /api/live/stream| GW
    ORG -->|/api & /api/live/stream| GW
    GW --> N1
    GW --> N2
    GW --> N3
    N1 --> DB
    N2 --> DB
    N3 --> DB
```

---

## Components & Ports

| Component | Directory | Port | Purpose |
| :--- | :--- | :--- | :--- |
| **AgroDash User App** | `agrodash-app/` | `5185` | Separate role-enforced login portals & workspaces for **Farmers**, **Personal Supervisors**, and **10-Min Delivery Riders** |
| **Organisation Management Website** | `org-portal/` | `5184` | Dedicated internal website strictly for **AgroDash Organisation Staff** (`org_admin`, `org_ops`) |
| **Cloud Gateway / Load Balancer** | `cloud-gateway/` | `5000` | Multi-node reverse proxy balancing REST & SSE traffic across 3 backend API workers |
| **REST, AI & SSE API Cluster (×3)** | `server/` | `5001`, `5002`, `5003` | Express API + AI Agronomist & Scheme Eligibility Engine + WAL-mode `node:sqlite` Data Store |

---

## Features by Character Portal

### 1. Farmer Portal (`http://localhost:5185/login/farmer`)
- **10-Minute Agri-Supply Store**: Browse Micro-Hub inventory (fertilizers, pesticides, seeds, drip kits, micronutrients) and dispatch express orders with a **live 10:00 SLA countdown timer**, real-time moving EV rider map, and 4-digit Delivery OTP.
- **AI Crop Agronomist**: Describe crop symptoms (yellowing leaves, bollworm holes, fungal blight, drought stress) → receives structured AI diagnosis, confidence score, tailored action plan, and **1-click Add Recommended Supplies to 10-Min Cart**.
- **AI Government Scheme Eligibility Matcher**: Automatically scores **PM-KISAN**, **PMFBY**, **PM-KUSUM Solar Pump Subsidy**, **Kisan Credit Card (KCC)**, **Soil Health Card**, and **PKVY Organic** against the farmer's land acreage, crop, state, irrigation, and income.
- **Personal Supervisor Guided Support**: 1-click guided scheme application, interactive document upload checklist, and **real-time live 1-on-1 chat** with your assigned Agri-Supervisor.

### 2. Personal Agri-Supervisor Portal (`http://localhost:5185/login/supervisor`)
- View assigned farmers, their farm profiles, and top AI-matched schemes.
- Verify individual farmer documents (`Aadhaar`, `Land Patta / 7-12`, `Borewell Proof`, `Crop Sowing Certificate`), post guidance notes, and advance application statuses (`Docs Pending → In Review → Docs Verified → Submitted to Govt Portal → Approved`).
- Live real-time 1-on-1 chat with each assigned farmer.

### 3. 10-Min Delivery Rider Portal (`http://localhost:5185/login/rider`)
- Go Online/Offline at your Micro-Hub, track live 10-minute SLA countdown clocks, claim new orders, and execute `Start Delivery → Arrived at Farm → Verify Farmer 4-Digit OTP & Deliver` to earn base pay + ₹20 on-time 10-minute SLA bonus.

### 4. Dedicated Organisation Management Website (`http://localhost:5184`)
- Strictly restricted to `org_admin` and `org_ops` (all non-org logins rejected with `403 Forbidden`).
- **Executive Overview & Live 10-Min Map**, **10-Min Fulfillment Queue & Rider Dispatch**, **Guided Govt. Schemes & Supervisor Assignment** (+ publish new schemes to the live AI engine), **Micro-Hub Inventory Management**, **Users & Org Staff Provisioning**, **Cloud Gateway, AI Inference Log & SQLite Data Store Telemetry**, **Audit Logs**, and **1-Click Reset 2 Demo Records**.

---

## Prerequisites & Setup

- **Node.js v22.5+ / v24+ / v26+** (uses built-in `node:sqlite`)

### 1. Clone & Install Dependencies
```bash
git clone https://github.com/anurag20043/AgroDash.git
cd AgroDash
```

**Windows (PowerShell):**
```powershell
npm.cmd --prefix server install
npm.cmd --prefix agrodash-app install
npm.cmd --prefix org-portal install
```

**macOS / Linux:**
```bash
npm --prefix server install
npm --prefix agrodash-app install
npm --prefix org-portal install
```

### 2. Start Everything in One Command
```powershell
npm.cmd start   # or `npm start` on macOS/Linux
```

This launches all 3 Cloud API nodes (`5001–5003`), the Cloud Gateway (`5000`), the **AgroDash User App** (`http://localhost:5185`), and the **Organisation Management Website** (`http://localhost:5184`).

---

## Pre-Seeded Live Demo Accounts (2 per Role)

Every login screen includes **1-click Auto-Fill buttons** for both demo accounts.

| Role | Portal URL | Demo Account 1 | Demo Account 2 | Password |
| :--- | :--- | :--- | :--- | :--- |
| **Farmer** | `http://localhost:5185/login/farmer` | `farmer@agrodash.app` *(Ramesh Naidu — Warangal)* | `lakshmi@agrodash.app` *(Lakshmi Devi — Nashik)* | `Agro@123` |
| **Personal Supervisor** | `http://localhost:5185/login/supervisor` | `supervisor@agrodash.app` *(Dr. Sneha Patil)* | `raghav.sup@agrodash.app` *(Raghavendra Rao)* | `Agro@123` |
| **10-Min Rider** | `http://localhost:5185/login/rider` | `rider@agrodash.app` *(Ravi Kumar — EV Trike)* | `mahesh.rider@agrodash.app` *(Mahesh Goud)* | `Agro@123` |
| **Organisation Staff** | `http://localhost:5184/login` | `admin@agrodash.org` *(Kavita Reddy — Super Admin)* | `ops@agrodash.org` *(Manoj Kulkarni — Ops Lead)* | `Admin@123` |
