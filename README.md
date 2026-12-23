# VendorFlow — Volopay assignment starter

VendorFlow is a small vendor-onboarding workspace. Claude does the interpretation and writing; this application only stores, edits, lists and publishes records. There are no AI SDKs, model calls, or AI API keys in this codebase.

## Included
- Vendor dashboard with counts by status
- Create and edit vendor records
- Checklist storage
- Publish flag
- MCP Streamable HTTP endpoint at `/mcp`
- MCP tools: `create_vendor`, `list_vendors`, `get_vendor`, `update_vendor`, `publish_vendor`

## Run locally
Requires Node.js 22+.

```bash
npm install
npm start
```


## Connect Claude
Deploy the app to a public HTTPS host, then add the deployed MCP URL ending in `/mcp` as a custom connector in a Claude environment that supports remote MCP servers. The exact UI steps and availability depend on your Claude plan/workspace. Example URL:

`https://YOUR-APP-DOMAIN/mcp`

Example prompt:
> Create a vendor named ABC Technologies in the IT services industry. Add GST registration, PAN card, bank details, signed agreement and company registration certificate to its checklist. Set the status to In Progress.

Then open the VendorFlow dashboard and edit the record.

## Deploy on Render
1. Push this folder to a GitHub repository.
2. In Render, create a new Blueprint and select the repository.
3. Render reads `render.yaml` and provisions the web service and persistent disk.
4. Wait for deployment, then open the Render URL.
5. Test `/api/health`, the dashboard, and the MCP endpoint.
6. Add `https://YOUR-RENDER-URL/mcp` to Claude as a remote MCP connector.

A public app URL and MCP connector must be tested in the target Claude account before submission. Do not claim the app is live until that test passes.

## Important production work before real customers
This is an assignment MVP, not a production-ready compliance system. It currently has no authentication, tenant isolation, role-based access, audit log, encryption-at-rest configuration, rate limiting or malware scanning. Do not enter real PAN, GST, bank or other sensitive vendor data until those controls are implemented. For the assignment, use fictional sample vendor information.

## Suggested demo flow
1. Show the empty or seeded dashboard.
2. In Claude, create ABC Technologies with a five-item checklist.
3. Show the MCP tool result.
4. Refresh VendorFlow and show the new record.
5. Edit the industry/status/checklist in the UI.
6. Publish the record and show the Live label.
7. Explain that the application contains no AI API key or model call.

## Architecture
Claude (customer's plan) → MCP Streamable HTTP (`/mcp`) → deterministic app tools → SQLite → VendorFlow web UI.

The app never sends user data to an AI provider.
