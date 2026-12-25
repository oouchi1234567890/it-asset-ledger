# IT Asset Ledger

[日本語](README.md) | **English**

I’m developing this app to learn how an IT asset ledger works and how to build one.

A web application for centrally managing and visualizing IT assets, software licenses, contract renewal dates, license shortages and surpluses, and estimated costs.

This is a prototype for local evaluation, built with React, TypeScript, and Cloudflare D1.

> **Current status: In development and evaluation (local version)**
>
> The configuration is not intended for production use or cloud deployment. Please use fictional data only. Do not enter actual company information, contract information, personal data, or license keys.

## Screen examples

The **Oshin Assets D1 development build** uses a top navigation bar and a light blue background. Desktop users can compare contracts in a table. On a narrow screen, each contract appears as a separate card.

[License list](#license-list) · [Management overview](#management-overview) · [Registration](#registration) · [Mobile view](#mobile-view)

> These screenshots show fictional data in the Japanese development build. Menu names and layouts may differ from the code in this repository. A fresh installation starts without these records.

### License list

Open **Licenses → All Licenses** to compare purchased quantities, calculated holdings, and verification status.

![Japanese license list showing 30 matching contracts, with 28 verified and 2 needing review](docs/screenshots/Oshin-D1-licenses.png)

- **Find a contract.** Search by product, manufacturer, or management ID, then narrow the results by state and contract type. The three counts above the table reflect the current filters.
- **Read the status indicators.** The first Windows 11 contract is active, but its holdings have yet to be calculated. The amber badge flags the record for review. The green dot indicates that the contract is active.
- **Open a record.** Select the blue management ID or the arrow at the end of a row. The example shows the first 10 of 30 matches.

### Management overview

Open **License Management** to see holdings on the selected date and a 12-month summary of shortages, surplus, and estimated costs.

![Japanese management overview with three holdings cards and a summary of shortages, surplus, and costs](docs/screenshots/Oshin-D1-overview.png)

- **Read each metric separately.** The example shows 16 cores, 55 NUP, 55 Processor units, and 80 users. The quantities stay separate because the licensing metrics differ.
- **Choose a category.** The first card opens the holdings list. The second opens perpetual contracts. The subscription card takes you to contract and subscription management.
- **Review the evidence.** The arrow above the cost summary opens a product breakdown of potential purchases and surplus.

### Registration

Choose **+ New** in the upper right of the license list to record a purchase. You can register a contract before assigning it to a device or user.

![Japanese registration form showing sample buttons, the automatic management ID, and required manufacturer and product fields](docs/screenshots/Oshin-D1-registration.png)

1. Enter the manufacturer, product name, and contract type. An asterisk marks required fields. The application assigns the management ID when you save.
2. Review quantities, purchase units, contract dates, usage terms, and management information. The sample buttons at the top let you try configurations such as SQL Server.
3. For an Office suite, check the order before entering separate licenses for included applications such as Excel or Word. This avoids double counting.

### Mobile view

At **390 pixels wide**, the same contracts appear as cards below the search and filter controls.

![Japanese mobile license list showing filters and the Windows 11 card with quantities, status, and last update](docs/screenshots/Oshin-D1-mobile.png)

- Open the menu at the top left to switch ledgers, or use the button at the top right to register a purchase.
- Each card lists the management ID, quantities, verification status, contract state, and last update vertically. Tap the arrow in the upper right of the card to open the record.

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
├── docs/screenshots/    # Screenshots used in both READMEs
├── package.json         # Dependencies and commands
├── wrangler.jsonc       # Local Workers/D1 configuration
├── README.md            # Japanese documentation
└── README_EN.md         # English documentation
```

## 8. Development status and remaining work

On December 26, 2026, we checked the updated design in the D1 development environment.

- We checked 494 layout combinations across 19 screens, Japanese and English, and 13 viewport widths from 320 to 1,920 pixels.
- We tested search, filters, pagination, record details, and language switching at desktop and mobile widths.
- Type checking, the build, and all 323 automated tests passed.

This GitHub version is an evaluation copy that excludes personal information and local databases. The results above refer to the original development version. A fresh clone of this repository has not yet been independently retested. The original test files are not included in this repository.

Remaining work:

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
