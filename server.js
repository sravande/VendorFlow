const express = require("express");
const Database = require("better-sqlite3");
const { randomUUID } = require("crypto");
const { McpServer } = require("@modelcontextprotocol/sdk/server/mcp.js");
const { StreamableHTTPServerTransport } = require("@modelcontextprotocol/sdk/server/streamableHttp.js");
const { z } = require("zod");

const app = express();

app.use(express.json({ limit: "1mb" }));

// Explicitly serve the VendorFlow homepage
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

// Serve frontend static files
app.use(express.static(path.join(__dirname, "public")));

const fs = require("fs");

console.log("Server directory:", __dirname);
console.log("Public directory:", path.join(__dirname, "public"));
console.log(
  "Index.html exists:",
  fs.existsSync(path.join(__dirname, "public", "index.html"))
);


const path = require("path");

const db = new Database(process.env.DB_PATH || "vendorflow.db");
db.pragma("journal_mode = WAL");
db.exec(`
CREATE TABLE IF NOT EXISTS vendors (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT DEFAULT '',
 industry TEXT DEFAULT '', status TEXT NOT NULL DEFAULT 'Pending',
 checklist TEXT NOT NULL DEFAULT '[]', notes TEXT DEFAULT '',
 published INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
)`);

const all = () => db.prepare("SELECT * FROM vendors ORDER BY created_at DESC").all().map(parseVendor);
function parseVendor(v) { return { ...v, checklist: JSON.parse(v.checklist), published: !!v.published }; }
function getVendor(id) {
  const v = db.prepare("SELECT * FROM vendors WHERE id=?").get(id);
  return v ? parseVendor(v) : null;
}
function createVendor(input) {
  const id = randomUUID(), now = new Date().toISOString();
  const checklist = (input.checklist || []).map(x => typeof x === "string" ? { name:x, status:"Pending" } : { name:x.name, status:x.status || "Pending" });
  db.prepare(`INSERT INTO vendors (id,name,email,industry,status,checklist,notes,published,created_at,updated_at)
  VALUES (?,?,?,?,?,?,?,?,?,?)`).run(id, input.name, input.email || "", input.industry || "", input.status || "Pending", JSON.stringify(checklist), input.notes || "", 0, now, now);
  return getVendor(id);
}
function updateVendor(id, patch) {
  const current = getVendor(id); if (!current) return null;
  const next = { ...current, ...patch, updated_at:new Date().toISOString() };
  db.prepare(`UPDATE vendors SET name=?,email=?,industry=?,status=?,checklist=?,notes=?,published=?,updated_at=? WHERE id=?`)
    .run(next.name, next.email, next.industry, next.status, JSON.stringify(next.checklist), next.notes, next.published ? 1 : 0, next.updated_at, id);
  return getVendor(id);
}
app.get("/api/health", (_,res) => res.json({ ok:true, service:"VendorFlow", aiEmbedded:false }));
app.get("/api/vendors", (_,res) => res.json(all()));
app.post("/api/vendors", (req,res) => {
  if (!req.body?.name?.trim()) return res.status(400).json({error:"Vendor name is required"});
  res.status(201).json(createVendor(req.body));
});
app.get("/api/vendors/:id", (req,res) => {
  const v=getVendor(req.params.id); return v ? res.json(v) : res.status(404).json({error:"Vendor not found"});
});
app.patch("/api/vendors/:id", (req,res) => {
  const v=updateVendor(req.params.id, req.body || {});
  return v ? res.json(v) : res.status(404).json({error:"Vendor not found"});
});
app.post("/api/vendors/:id/publish", (req,res) => {
  const v=updateVendor(req.params.id,{published:true});
  return v ? res.json(v) : res.status(404).json({error:"Vendor not found"});
});

// MCP tools: Claude supplies the reasoning; these tools only perform deterministic app operations.
function makeMcpServer() {
  const server = new McpServer({ name:"vendorflow", version:"1.0.0" });
  server.tool("create_vendor", "Create a vendor record and onboarding checklist in VendorFlow.",
    { name:z.string(), email:z.string().optional(), industry:z.string().optional(), status:z.enum(["Pending","In Progress","Approved"]).optional(), checklist:z.array(z.string()).optional(), notes:z.string().optional() },
    async args => ({ content:[{type:"text", text:JSON.stringify(createVendor(args),null,2)}] })
  );
  server.tool("list_vendors", "List vendor records and their onboarding progress.",
    { status:z.enum(["Pending","In Progress","Approved"]).optional() },
    async args => {
      const rows=all().filter(v=>!args.status || v.status===args.status);
      return { content:[{type:"text",text:JSON.stringify(rows,null,2)}] };
    }
  );
  server.tool("get_vendor", "Get one vendor record by its ID.",
    { id:z.string() },
    async args => {
      const v=getVendor(args.id);
      return { content:[{type:"text",text:v?JSON.stringify(v,null,2):"Vendor not found"}], isError:!v };
    }
  );
  server.tool("update_vendor", "Edit a vendor's details, status, checklist or notes.",
    { id:z.string(), name:z.string().optional(), email:z.string().optional(), industry:z.string().optional(), status:z.enum(["Pending","In Progress","Approved"]).optional(), checklist:z.array(z.string()).optional(), notes:z.string().optional() },
    async args => {
      const {id,...patch}=args; const v=updateVendor(id,patch);
      return { content:[{type:"text",text:v?JSON.stringify(v,null,2):"Vendor not found"}], isError:!v };
    }
  );
  server.tool("publish_vendor", "Mark a vendor onboarding record as published in VendorFlow.",
    { id:z.string() },
    async args => {
      const v=updateVendor(args.id,{published:true});
      return { content:[{type:"text",text:v?JSON.stringify(v,null,2):"Vendor not found"}], isError:!v };
    }
  );
  return server;
}

app.post("/mcp", async (req,res) => {
  try {
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    const server = makeMcpServer();
    res.on("close", () => { transport.close(); server.close(); });
    await server.connect(transport);
    await transport.handleRequest(req,res,req.body);
  } catch (e) {
    console.error("MCP error:",e);
    if (!res.headersSent) res.status(500).json({error:"MCP request failed"});
  }
});
app.get("/mcp", async (_req,res) => res.status(405).json({error:"Use an MCP client that supports Streamable HTTP POST requests."}));
app.delete("/mcp", async (_req,res) => res.status(405).json({error:"Stateless MCP endpoint; no session to delete."}));

const port=process.env.PORT || 3000;
app.listen(port,()=>console.log(`VendorFlow running on port ${port}`));
