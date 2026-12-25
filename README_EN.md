# IT Asset Ledger

[日本語](README.md) | **English**

A web application for centrally managing and visualizing IT assets, software licenses, contract renewal dates, license shortages and surpluses, and estimated costs.

This is a prototype for local evaluation, built with React, TypeScript, and Cloudflare D1.

> **Current status: In development and evaluation (local version)**
>
> The configuration is not intended for production use or cloud deployment. Please use fictional data only. Do not enter actual company information, contract information, personal data, or license keys.

## 1. Project goals

Managing IT assets requires keeping track of many different types of information, including PCs, servers, software purchase agreements, and cloud service subscriptions.

License management also requires understanding the number of licenses needed, the period during which they can be used, and the terms of the relevant agreements, rather than simply counting purchased licenses. This project aims to organize information from multiple registers and support decisions such as:

- How many licenses are currently held?
- Are there shortages or surpluses compared with the number of licenses required?
- When do contracts need to be renewed?
- What might new purchases or subscriptions cost?
- Is confirmed information clearly distinguished from information that requires further review, such as contract terms?

## 2. Main features

| Category | Information and functions |
| --- | --- |
| License management | Register, edit, and list license agreements; distinguish perpetual and subscription licenses |
| License balance | Compare holdings and requirements as of a selected date; identify shortages, surpluses, and estimated costs |
| On-premises assets | PC and server inventory, links to OS and Office records, equipment lifecycle status |
| Microsoft | Manage and estimate licenses for Windows, Office/Microsoft 365, and SQL Server |
| Oracle | Estimate Processor and Named User Plus (NUP) licenses separately; manage contract-based holdings and requirements |
| AWS | Accounts, resources, billing agreements, and cost estimates based on registered information |
| Azure | Azure Arc SQL resource and contract information, including lifecycle management |
| Oracle Cloud | Manage subscriptions, cloud resources, and usage |
| Contract renewals | Renewal dates, timeline display, and upcoming contracts |
| Backup | Export and restore local ledger data |
| Interface | Japanese/English language switching, search, filters, and pagination |

Cloud resource and pricing information is based on manually entered records. Automatic retrieval of actual resources or billing data from AWS, Azure, or Oracle Cloud has not been implemented.

## 3. Example use case

Imagine registering the following fictional data for the same product and license metric.

| Item | Input or result |
| --- | ---: |
| Valid licenses held | 30 |
| Licenses required | 40 |
| License shortage | 10 |
| Illustrative monthly unit price (fictional) | ¥1,000 |
| Simple estimate of additional monthly cost | ¥10,000 |

Comparing the number of licenses held with the number required helps identify the shortage and estimate the additional purchase cost. The amounts above are fictional examples for explanation, not actual product prices or preloaded data.

When license types, metrics, contract start/end dates, or reuse conditions differ, quantities should not simply be added together, and surplus licenses should not automatically be treated as available for reassignment.

## 4. Technology stack

| Component | Technology |
| --- | --- |
| Front end | React / TypeScript |
| Back end | Hono / Cloudflare Workers (local development) |
| Database | Cloudflare D1 (local SQLite-based storage) |
| Development and build | Vite / Wrangler / npm |
| User interface | CSS / Lucide React |
| Testing | Vitest (used in the original development environment) |

### System architecture

```mermaid
flowchart LR
    A["Web browser"] --> B["React / TypeScript"]
    B --> C["Hono API"]
    C --> D["Local D1 database"]
```

Data is stored in the local D1 database. Deploying to an external cloud or subscribing to paid services is not part of this evaluation procedure.

## 5. Running locally

### Prerequisites

- Git
- Node.js and npm (Node.js 22.23.4 was used in the original development environment)
- A web browser

### Step 1: Get the source code

```bash
git clone https://github.com/oouchi1234567890/it-asset-ledger.git
cd it-asset-ledger
```

### Step 2: Install dependencies

```bash
npm ci
```

### Step 3: Prepare the local database

```bash
npm run db:migrate
```

This command uses the `--local` option to create tables in the repository's local database. The initial database does not contain any actual ledger data.

### Step 4: Start the development server

```bash
npm run dev
```

Open [http://127.0.0.1:4174/](http://127.0.0.1:4174/) in a browser on the same computer.

### Step 5: Stop the server

Press `Ctrl+C` in the terminal where the development server is running.

> If another application is using port 4174, the server will fail to start. Check which application is using the port before stopping any existing service.

## 6. Basic usage

1. Register a fictional product name, contract type, quantity, and contract period in the license registration screen.
2. Review the registered information in the all-licenses list.
3. Enter license requirements in the shortage/surplus screen and compare them with holdings as of the selected date.
4. Check renewal deadlines in the contract and subscription management section.
5. Use the Microsoft and Oracle estimation screens or the cloud and on-premises asset management screens as needed.
6. Export ledger data from the backup and restore screen.

Confirmed information is kept separate from information requiring review. Do not rely on displayed estimates for purchasing decisions when prices, quantities, or entitlement conditions are uncertain.

### Development commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the local development server |
| `npm run db:migrate` | Apply migrations to the local database |
| `npm run db:migrations:list` | Check local database migration status |
| `npm run typecheck` | Run TypeScript type checking |
| `npm run build` | Run type checking and build the application |

## 7. Directory structure

```text
it-asset-ledger/
├── src/                 # Screens and front-end logic
│   └── shared/          # Shared logic for licenses, estimates, etc.
├── worker/              # API and back-end logic
├── migrations/          # Local database schema and migration history
├── public/              # Static files
├── package.json         # Dependencies and commands
├── wrangler.jsonc       # Local Workers/D1 configuration
├── README.md            # Japanese documentation
└── README_EN.md         # English documentation
```

## 8. Development status and remaining work

The following was verified in the original development version as of October 27, 2026:

- A consistent design was applied to 19 screen routes.
- Type checking, the build, and 323 automated tests passed.

This GitHub version is an evaluation copy that excludes personal information and local databases. The results above refer to the original development version. A fresh clone of this repository has not yet been independently retested. The original test files are not included in this repository.

Remaining work:

- Verify Japanese and English layouts and interactions on desktop and mobile devices.
- Verify Google account authentication, Cloudflare Access, and MFA in an actual environment.
- Explore methods for retrieving and integrating cloud billing information.
- Improve the accuracy of license assessments based on actual agreements and licensing terms.
- Validate the distribution copy and prepare its test environment.

## 9. Important notes

- This project is currently intended for local evaluation. Demo mode does not require production authentication. Do not expose it externally or enter real data.
- Do not commit actual databases, backups, credentials, or personal information to GitHub.
- License calculations and prices are for reference only. They do not guarantee the latest official contract terms, prices, or actual billing amounts of each vendor.
- Test backup and restoration with fictional data, and avoid overwriting existing data unintentionally.
- See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for information about third-party dependencies.

## 10. Disclaimer

This software is provided "AS IS", without any express or implied warranty of accuracy, safety, operation, or fitness for a particular purpose.

Use of this software is at the user's own discretion and risk. To the extent permitted by applicable law, the developer and provider shall not be liable for any damage, loss or corruption of data, business interruption, costs, lost profits, or other direct or indirect losses arising from the use of or inability to use this software.

This disclaimer does not apply to any liability that cannot be limited or excluded under applicable law.
