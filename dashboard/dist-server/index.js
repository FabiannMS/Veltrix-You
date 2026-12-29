// server/index.ts
import express from "express";
import cors from "cors";
import path2 from "path";
import { fileURLToPath as fileURLToPath2 } from "url";

// server/routes/auth.ts
import { Router } from "express";
import { compareSync, hashSync as hashSync2 } from "bcryptjs";

// server/prisma/client.ts
import initSqlJs from "sql.js";
import { hashSync } from "bcryptjs";
import { randomUUID } from "crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "fs";
import { createRequire } from "module";
import path from "path";
import { fileURLToPath } from "url";
var __dirname = path.dirname(fileURLToPath(import.meta.url));
var require2 = createRequire(import.meta.url);
function resolveDbPath() {
  if (process.env.DATABASE_PATH) {
    return path.resolve(process.env.DATABASE_PATH);
  }
  const direct = path.resolve(__dirname, "dev.db");
  if (existsSync(direct) || path.basename(__dirname) === "prisma") {
    return direct;
  }
  return path.resolve(__dirname, "../server/prisma/dev.db");
}
var DB_PATH = resolveDbPath();
var DEFAULT_PROVIDERS = [
  { id: "openrouter", name: "OpenRouter", baseUrl: "https://openrouter.ai/api/v1", selectedModel: "openai/gpt-4o", isActive: false },
  { id: "openai", name: "OpenAI", baseUrl: "https://api.openai.com/v1", selectedModel: "gpt-4o", isActive: false },
  { id: "anthropic", name: "Anthropic", baseUrl: "https://api.anthropic.com/v1", selectedModel: "claude-3-5-sonnet-20241022", isActive: false },
  { id: "google", name: "Google Gemini", baseUrl: "https://generativelanguage.googleapis.com/v1beta", selectedModel: "gemini-2.0-flash", isActive: false },
  { id: "groq", name: "Groq", baseUrl: "https://api.groq.com/openai/v1", selectedModel: "llama-3.3-70b-versatile", isActive: true }
];
var DEFAULT_SKILLS = [
  { id: "web-search", name: "Web Search", description: "Enables real-time web search capabilities for up-to-date information", systemPrompt: "You can search the web for current information when needed. Use web search to find recent data, news, and facts.", icon: "Globe", enabled: false },
  { id: "code-review", name: "Code Review", description: "Systematic code review with security analysis and best practices", systemPrompt: "When reviewing code, check for security vulnerabilities, performance issues, and adherence to best practices. Provide actionable feedback.", icon: "Code2", enabled: false },
  { id: "debugging", name: "Debugging", description: "Structured debugging approach with root cause analysis", systemPrompt: "Follow a systematic approach to debugging: reproduce the issue, isolate variables, check assumptions, and verify fixes.", icon: "Bug", enabled: false },
  { id: "creative", name: "Creative Writing", description: "Enhanced creative writing with vivid language and narrative structure", systemPrompt: "Use vivid language, strong narrative structure, and creative techniques. Adapt tone and style to the requested format.", icon: "Pen", enabled: false },
  { id: "data-analysis", name: "Data Analysis", description: "Structured data analysis with statistical rigor", systemPrompt: "Approach data analysis methodically: understand the data, clean and preprocess, apply appropriate statistical methods, and visualize results clearly.", icon: "BarChart3", enabled: false }
];
var SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS "Config" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "password" TEXT NOT NULL,
  "tunnelUrl" TEXT NOT NULL DEFAULT '',
  "tunnelPort" INTEGER NOT NULL DEFAULT 3000,
  "cavemanMode" INTEGER NOT NULL DEFAULT 0,
  "cacheEnabled" INTEGER NOT NULL DEFAULT 0,
  "cacheTTL" INTEGER NOT NULL DEFAULT 300,
  "avatarUrl" TEXT NOT NULL DEFAULT '',
  "themeMode" TEXT NOT NULL DEFAULT 'dark',
  "themeAccent" TEXT NOT NULL DEFAULT 'indigo',
  "workingDir" TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS "Cache" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "response" TEXT NOT NULL,
  "model" TEXT NOT NULL,
  "createdAt" INTEGER NOT NULL,
  "expiresAt" INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS "Provider" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "name" TEXT NOT NULL,
  "apiKey" TEXT NOT NULL DEFAULT '',
  "selectedModel" TEXT NOT NULL DEFAULT '',
  "baseUrl" TEXT NOT NULL,
  "isActive" INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS "Personality" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "systemPrompt" TEXT NOT NULL DEFAULT 'You are a helpful AI assistant.',
  "temperature" REAL NOT NULL DEFAULT 0.7,
  "maxTokens" INTEGER NOT NULL DEFAULT 4096,
  "topP" REAL NOT NULL DEFAULT 1.0,
  "frequencyPenalty" REAL NOT NULL DEFAULT 0.0,
  "activePreset" TEXT NOT NULL DEFAULT 'Default'
);

CREATE TABLE IF NOT EXISTS "Skill" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "name" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "systemPrompt" TEXT NOT NULL,
  "icon" TEXT NOT NULL DEFAULT 'Bot',
  "enabled" INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS "Combo" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "name" TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS "ComboItem" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "model" TEXT NOT NULL,
  "order" INTEGER NOT NULL DEFAULT 0,
  "comboId" TEXT NOT NULL,
  FOREIGN KEY ("comboId") REFERENCES "Combo" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "Chat" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "title" TEXT NOT NULL,
  "createdAt" INTEGER NOT NULL,
  "updatedAt" INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS "Message" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "role" TEXT NOT NULL,
  "content" TEXT NOT NULL,
  "files" TEXT NOT NULL DEFAULT '[]',
  "chatId" TEXT NOT NULL,
  "createdAt" INTEGER NOT NULL,
  FOREIGN KEY ("chatId") REFERENCES "Chat" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "Session" (
  "token" TEXT NOT NULL PRIMARY KEY,
  "createdAt" INTEGER NOT NULL
);
`;
var dbInstance = null;
var initPromise = null;
function persist(db) {
  const dir = path.dirname(DB_PATH);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  const data = Buffer.from(db.export());
  const tmpPath = `${DB_PATH}.tmp`;
  writeFileSync(tmpPath, data);
  renameSync(tmpPath, DB_PATH);
}
function toDate(value) {
  if (value instanceof Date) return value;
  if (typeof value === "number") return new Date(value);
  if (typeof value === "string") {
    const parsed = Number(value);
    return Number.isFinite(parsed) && /^\d+$/.test(value) ? new Date(parsed) : new Date(value);
  }
  return /* @__PURE__ */ new Date();
}
function toBool(value) {
  return value === true || value === 1 || value === "1";
}
function queryOne(db, sql, params = []) {
  const stmt = db.prepare(sql);
  try {
    stmt.bind(params);
    if (!stmt.step()) return null;
    return stmt.getAsObject();
  } finally {
    stmt.free();
  }
}
function queryAll(db, sql, params = []) {
  const stmt = db.prepare(sql);
  const rows = [];
  try {
    stmt.bind(params);
    while (stmt.step()) {
      rows.push(stmt.getAsObject());
    }
    return rows;
  } finally {
    stmt.free();
  }
}
function runWrite(db, sql, params = []) {
  const stmt = db.prepare(sql);
  try {
    stmt.run(params);
  } finally {
    stmt.free();
  }
  persist(db);
}
function mapConfig(row) {
  if (!row) return null;
  return {
    id: String(row.id),
    password: String(row.password),
    tunnelUrl: String(row.tunnelUrl ?? ""),
    tunnelPort: Number(row.tunnelPort ?? 3e3),
    cavemanMode: toBool(row.cavemanMode),
    cacheEnabled: toBool(row.cacheEnabled),
    cacheTTL: Number(row.cacheTTL ?? 300),
    avatarUrl: String(row.avatarUrl ?? ""),
    themeMode: String(row.themeMode ?? "dark"),
    themeAccent: String(row.themeAccent ?? "indigo"),
    workingDir: String(row.workingDir ?? "")
  };
}
function mapCache(row) {
  if (!row) return null;
  return {
    id: String(row.id),
    response: String(row.response),
    model: String(row.model),
    createdAt: toDate(row.createdAt),
    expiresAt: toDate(row.expiresAt)
  };
}
function mapProvider(row) {
  if (!row) return null;
  return {
    id: String(row.id),
    name: String(row.name),
    apiKey: String(row.apiKey ?? ""),
    selectedModel: String(row.selectedModel ?? ""),
    baseUrl: String(row.baseUrl),
    isActive: toBool(row.isActive)
  };
}
function mapPersonality(row) {
  if (!row) return null;
  return {
    id: String(row.id),
    systemPrompt: String(row.systemPrompt ?? "You are a helpful AI assistant."),
    temperature: Number(row.temperature ?? 0.7),
    maxTokens: Number(row.maxTokens ?? 4096),
    topP: Number(row.topP ?? 1),
    frequencyPenalty: Number(row.frequencyPenalty ?? 0),
    activePreset: String(row.activePreset ?? "Default")
  };
}
function mapSkill(row) {
  if (!row) return null;
  return {
    id: String(row.id),
    name: String(row.name),
    description: String(row.description ?? ""),
    systemPrompt: String(row.systemPrompt ?? ""),
    icon: String(row.icon ?? "Bot"),
    enabled: toBool(row.enabled)
  };
}
function mapComboItem(row) {
  return {
    id: String(row.id),
    model: String(row.model),
    order: Number(row.order ?? 0),
    comboId: String(row.comboId)
  };
}
function mapChat(row) {
  if (!row) return null;
  return {
    id: String(row.id),
    title: String(row.title),
    createdAt: toDate(row.createdAt),
    updatedAt: toDate(row.updatedAt)
  };
}
function mapMessage(row) {
  return {
    id: String(row.id),
    role: String(row.role),
    content: String(row.content),
    files: String(row.files ?? "[]"),
    chatId: String(row.chatId),
    createdAt: toDate(row.createdAt)
  };
}
function mapSession(row) {
  if (!row) return null;
  return {
    token: String(row.token),
    createdAt: toDate(row.createdAt)
  };
}
function ensureDefaults(db) {
  let changed = false;
  if (!queryOne(db, 'SELECT id FROM "Config" WHERE id = ?', ["main"])) {
    db.run(
      'INSERT INTO "Config" (id, password, tunnelUrl, tunnelPort, cavemanMode, cacheEnabled, cacheTTL, avatarUrl, themeMode, themeAccent, workingDir) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ["main", hashSync("admin123", 10), "", Number(process.env.PORT) || 3e3, 0, 0, 300, "", "dark", "indigo", ""]
    );
    changed = true;
  }
  for (const p of DEFAULT_PROVIDERS) {
    if (!queryOne(db, 'SELECT id FROM "Provider" WHERE id = ?', [p.id])) {
      db.run(
        'INSERT INTO "Provider" (id, name, apiKey, selectedModel, baseUrl, isActive) VALUES (?, ?, ?, ?, ?, ?)',
        [p.id, p.name, "", p.selectedModel, p.baseUrl, p.isActive ? 1 : 0]
      );
      changed = true;
    }
  }
  if (!queryOne(db, 'SELECT id FROM "Personality" WHERE id = ?', ["main"])) {
    db.run(
      'INSERT INTO "Personality" (id, systemPrompt, temperature, maxTokens, topP, frequencyPenalty, activePreset) VALUES (?, ?, ?, ?, ?, ?, ?)',
      ["main", "You are a helpful AI assistant.", 0.7, 4096, 1, 0, "Default"]
    );
    changed = true;
  }
  for (const s of DEFAULT_SKILLS) {
    if (!queryOne(db, 'SELECT id FROM "Skill" WHERE id = ?', [s.id])) {
      db.run(
        'INSERT INTO "Skill" (id, name, description, systemPrompt, icon, enabled) VALUES (?, ?, ?, ?, ?, ?)',
        [s.id, s.name, s.description, s.systemPrompt, s.icon, s.enabled ? 1 : 0]
      );
      changed = true;
    }
  }
  return changed;
}
async function initDb() {
  if (dbInstance) return dbInstance;
  if (initPromise) return initPromise;
  initPromise = (async () => {
    const wasmPath = require2.resolve("sql.js/dist/sql-wasm.wasm");
    const SQL = await initSqlJs({
      locateFile: () => wasmPath
    });
    let db;
    if (existsSync(DB_PATH)) {
      const fileBuffer = readFileSync(DB_PATH);
      db = new SQL.Database(fileBuffer);
    } else {
      db = new SQL.Database();
    }
    db.run(SCHEMA_SQL);
    const seeded = ensureDefaults(db);
    if (seeded || !existsSync(DB_PATH)) {
      persist(db);
    }
    dbInstance = db;
    return db;
  })();
  return initPromise;
}
function getComboWithItems(db, combo, include) {
  if (!combo) return null;
  const base = { id: String(combo.id), name: String(combo.name) };
  if (!include?.items) return base;
  const dir = include.items?.orderBy?.order === "desc" ? "DESC" : "ASC";
  const items = queryAll(db, `SELECT * FROM "ComboItem" WHERE comboId = ? ORDER BY "order" ${dir}`, [base.id]).map(mapComboItem);
  return { ...base, items };
}
function buildUpdateClause(data, allowed) {
  const sets = [];
  const values = [];
  for (const key of allowed) {
    if (data[key] === void 0) continue;
    sets.push(`"${key}" = ?`);
    const val = data[key];
    if (typeof val === "boolean") values.push(val ? 1 : 0);
    else if (val instanceof Date) values.push(val.getTime());
    else values.push(val);
  }
  return { sql: sets.join(", "), values };
}
var prisma = {
  config: {
    async findUnique({ where }) {
      const db = await initDb();
      return mapConfig(queryOne(db, 'SELECT * FROM "Config" WHERE id = ?', [where.id]));
    },
    async update({ where, data }) {
      const db = await initDb();
      const clause = buildUpdateClause(data, [
        "password",
        "tunnelUrl",
        "tunnelPort",
        "cavemanMode",
        "cacheEnabled",
        "cacheTTL",
        "avatarUrl",
        "themeMode",
        "themeAccent",
        "workingDir"
      ]);
      if (clause.sql) {
        runWrite(db, `UPDATE "Config" SET ${clause.sql} WHERE id = ?`, [...clause.values, where.id]);
      }
      const updated = mapConfig(queryOne(db, 'SELECT * FROM "Config" WHERE id = ?', [where.id]));
      if (!updated) throw new Error("Config not found");
      return updated;
    },
    async upsert({ where, create, update }) {
      const db = await initDb();
      const existing = queryOne(db, 'SELECT * FROM "Config" WHERE id = ?', [where.id]);
      if (existing) {
        return prisma.config.update({ where, data: update });
      }
      runWrite(
        db,
        'INSERT INTO "Config" (id, password, tunnelUrl, tunnelPort, cavemanMode, cacheEnabled, cacheTTL, avatarUrl, themeMode, themeAccent, workingDir) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          create.id ?? where.id,
          create.password ?? hashSync("admin123", 10),
          create.tunnelUrl ?? "",
          Number(create.tunnelPort ?? (Number(process.env.PORT) || 3e3)),
          create.cavemanMode ? 1 : 0,
          create.cacheEnabled ? 1 : 0,
          Number(create.cacheTTL ?? 300),
          create.avatarUrl ?? "",
          create.themeMode ?? "dark",
          create.themeAccent ?? "indigo",
          create.workingDir ?? ""
        ]
      );
      return mapConfig(queryOne(db, 'SELECT * FROM "Config" WHERE id = ?', [where.id]));
    }
  },
  cache: {
    async findUnique({ where }) {
      const db = await initDb();
      return mapCache(queryOne(db, 'SELECT * FROM "Cache" WHERE id = ?', [where.id]));
    },
    async delete({ where }) {
      const db = await initDb();
      const existing = mapCache(queryOne(db, 'SELECT * FROM "Cache" WHERE id = ?', [where.id]));
      runWrite(db, 'DELETE FROM "Cache" WHERE id = ?', [where.id]);
      return existing;
    },
    async upsert({ where, create, update }) {
      const db = await initDb();
      const existing = queryOne(db, 'SELECT id FROM "Cache" WHERE id = ?', [where.id]);
      if (existing) {
        const exp = update.expiresAt instanceof Date ? update.expiresAt.getTime() : Number(update.expiresAt);
        runWrite(db, 'UPDATE "Cache" SET response = ?, model = ?, expiresAt = ? WHERE id = ?', [
          update.response,
          update.model,
          exp,
          where.id
        ]);
      } else {
        const now = create.createdAt instanceof Date ? create.createdAt.getTime() : Date.now();
        const exp = create.expiresAt instanceof Date ? create.expiresAt.getTime() : Number(create.expiresAt);
        runWrite(db, 'INSERT INTO "Cache" (id, response, model, createdAt, expiresAt) VALUES (?, ?, ?, ?, ?)', [
          create.id ?? where.id,
          create.response,
          create.model,
          now,
          exp
        ]);
      }
      return mapCache(queryOne(db, 'SELECT * FROM "Cache" WHERE id = ?', [where.id]));
    }
  },
  provider: {
    async findMany() {
      const db = await initDb();
      return queryAll(db, 'SELECT * FROM "Provider"').map((r) => mapProvider(r));
    },
    async findFirst({ where } = {}) {
      const db = await initDb();
      if (where?.isActive !== void 0) {
        return mapProvider(queryOne(db, 'SELECT * FROM "Provider" WHERE isActive = ? LIMIT 1', [where.isActive ? 1 : 0]));
      }
      return mapProvider(queryOne(db, 'SELECT * FROM "Provider" LIMIT 1'));
    },
    async findUnique({ where }) {
      const db = await initDb();
      return mapProvider(queryOne(db, 'SELECT * FROM "Provider" WHERE id = ?', [where.id]));
    },
    async create({ data }) {
      const db = await initDb();
      runWrite(
        db,
        'INSERT INTO "Provider" (id, name, apiKey, selectedModel, baseUrl, isActive) VALUES (?, ?, ?, ?, ?, ?)',
        [data.id, data.name, data.apiKey ?? "", data.selectedModel ?? "", data.baseUrl, data.isActive ? 1 : 0]
      );
      return mapProvider(queryOne(db, 'SELECT * FROM "Provider" WHERE id = ?', [data.id]));
    },
    async update({ where, data }) {
      const db = await initDb();
      const clause = buildUpdateClause(data, ["name", "apiKey", "selectedModel", "baseUrl", "isActive"]);
      if (clause.sql) {
        runWrite(db, `UPDATE "Provider" SET ${clause.sql} WHERE id = ?`, [...clause.values, where.id]);
      }
      const updated = mapProvider(queryOne(db, 'SELECT * FROM "Provider" WHERE id = ?', [where.id]));
      if (!updated) throw new Error("Provider not found");
      return updated;
    },
    async updateMany({ where, data }) {
      const db = await initDb();
      const clause = buildUpdateClause(data, ["name", "apiKey", "selectedModel", "baseUrl", "isActive"]);
      if (!clause.sql) return { count: 0 };
      const conds = [];
      const params = [...clause.values];
      if (where?.isActive !== void 0) {
        conds.push("isActive = ?");
        params.push(where.isActive ? 1 : 0);
      }
      if (where?.id?.not !== void 0) {
        conds.push("id != ?");
        params.push(where.id.not);
      }
      const whereSql = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
      runWrite(db, `UPDATE "Provider" SET ${clause.sql} ${whereSql}`, params);
      return { count: db.getRowsModified() };
    },
    async upsert({ where, create, update }) {
      const db = await initDb();
      const existing = queryOne(db, 'SELECT id FROM "Provider" WHERE id = ?', [where.id]);
      if (existing) return prisma.provider.update({ where, data: update });
      return prisma.provider.create({ data: { ...create, id: create.id ?? where.id } });
    }
  },
  personality: {
    async findUnique({ where }) {
      const db = await initDb();
      return mapPersonality(queryOne(db, 'SELECT * FROM "Personality" WHERE id = ?', [where.id]));
    },
    async update({ where, data }) {
      const db = await initDb();
      const clause = buildUpdateClause(data, ["systemPrompt", "temperature", "maxTokens", "topP", "frequencyPenalty", "activePreset"]);
      if (clause.sql) {
        runWrite(db, `UPDATE "Personality" SET ${clause.sql} WHERE id = ?`, [...clause.values, where.id]);
      }
      const updated = mapPersonality(queryOne(db, 'SELECT * FROM "Personality" WHERE id = ?', [where.id]));
      if (!updated) throw new Error("Personality not found");
      return updated;
    },
    async upsert({ where, create, update }) {
      const db = await initDb();
      const existing = queryOne(db, 'SELECT id FROM "Personality" WHERE id = ?', [where.id]);
      if (existing) return prisma.personality.update({ where, data: update });
      runWrite(
        db,
        'INSERT INTO "Personality" (id, systemPrompt, temperature, maxTokens, topP, frequencyPenalty, activePreset) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [
          create.id ?? where.id,
          create.systemPrompt ?? "You are a helpful AI assistant.",
          Number(create.temperature ?? 0.7),
          Number(create.maxTokens ?? 4096),
          Number(create.topP ?? 1),
          Number(create.frequencyPenalty ?? 0),
          create.activePreset ?? "Default"
        ]
      );
      return mapPersonality(queryOne(db, 'SELECT * FROM "Personality" WHERE id = ?', [where.id]));
    }
  },
  skill: {
    async findMany({ where, orderBy } = {}) {
      const db = await initDb();
      const conds = [];
      const params = [];
      if (where?.enabled !== void 0) {
        conds.push("enabled = ?");
        params.push(where.enabled ? 1 : 0);
      }
      const whereSql = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
      const orderSql = orderBy?.name ? `ORDER BY name ${orderBy.name === "desc" ? "DESC" : "ASC"}` : "";
      return queryAll(db, `SELECT * FROM "Skill" ${whereSql} ${orderSql}`, params).map((r) => mapSkill(r));
    },
    async findUnique({ where }) {
      const db = await initDb();
      return mapSkill(queryOne(db, 'SELECT * FROM "Skill" WHERE id = ?', [where.id]));
    },
    async create({ data }) {
      const db = await initDb();
      runWrite(
        db,
        'INSERT INTO "Skill" (id, name, description, systemPrompt, icon, enabled) VALUES (?, ?, ?, ?, ?, ?)',
        [data.id, data.name, data.description ?? "", data.systemPrompt ?? "", data.icon ?? "Bot", data.enabled ? 1 : 0]
      );
      return mapSkill(queryOne(db, 'SELECT * FROM "Skill" WHERE id = ?', [data.id]));
    },
    async update({ where, data }) {
      const db = await initDb();
      const clause = buildUpdateClause(data, ["name", "description", "systemPrompt", "icon", "enabled"]);
      if (clause.sql) {
        runWrite(db, `UPDATE "Skill" SET ${clause.sql} WHERE id = ?`, [...clause.values, where.id]);
      }
      const updated = mapSkill(queryOne(db, 'SELECT * FROM "Skill" WHERE id = ?', [where.id]));
      if (!updated) throw new Error("Skill not found");
      return updated;
    },
    async upsert({ where, create, update }) {
      const db = await initDb();
      const existing = queryOne(db, 'SELECT id FROM "Skill" WHERE id = ?', [where.id]);
      if (existing) return prisma.skill.update({ where, data: update });
      return prisma.skill.create({ data: { ...create, id: create.id ?? where.id } });
    }
  },
  combo: {
    async findMany({ include, orderBy } = {}) {
      const db = await initDb();
      const orderSql = orderBy?.name ? `ORDER BY name ${orderBy.name === "desc" ? "DESC" : "ASC"}` : "";
      return queryAll(db, `SELECT * FROM "Combo" ${orderSql}`).map((c) => getComboWithItems(db, c, include));
    },
    async findUnique({ where, include }) {
      const db = await initDb();
      return getComboWithItems(db, queryOne(db, 'SELECT * FROM "Combo" WHERE id = ?', [where.id]), include);
    },
    async create({ data, include }) {
      const db = await initDb();
      runWrite(db, 'INSERT INTO "Combo" (id, name) VALUES (?, ?)', [data.id, data.name]);
      return getComboWithItems(db, queryOne(db, 'SELECT * FROM "Combo" WHERE id = ?', [data.id]), include);
    },
    async update({ where, data, include }) {
      const db = await initDb();
      if (data.name !== void 0) {
        runWrite(db, 'UPDATE "Combo" SET name = ? WHERE id = ?', [data.name, where.id]);
      }
      const updated = getComboWithItems(db, queryOne(db, 'SELECT * FROM "Combo" WHERE id = ?', [where.id]), include);
      if (!updated) throw new Error("Combo not found");
      return updated;
    },
    async delete({ where }) {
      const db = await initDb();
      const existing = queryOne(db, 'SELECT * FROM "Combo" WHERE id = ?', [where.id]);
      runWrite(db, 'DELETE FROM "ComboItem" WHERE comboId = ?', [where.id]);
      runWrite(db, 'DELETE FROM "Combo" WHERE id = ?', [where.id]);
      return existing ? { id: String(existing.id), name: String(existing.name) } : null;
    }
  },
  comboItem: {
    async count({ where } = {}) {
      const db = await initDb();
      const row = where?.comboId ? queryOne(db, 'SELECT COUNT(*) AS cnt FROM "ComboItem" WHERE comboId = ?', [where.comboId]) : queryOne(db, 'SELECT COUNT(*) AS cnt FROM "ComboItem"');
      return Number(row?.cnt ?? 0);
    },
    async create({ data }) {
      const db = await initDb();
      const id = data.id ?? randomUUID();
      runWrite(db, 'INSERT INTO "ComboItem" (id, model, "order", comboId) VALUES (?, ?, ?, ?)', [
        id,
        data.model,
        Number(data.order ?? 0),
        data.comboId
      ]);
      return mapComboItem(queryOne(db, 'SELECT * FROM "ComboItem" WHERE id = ?', [id]));
    },
    async update({ where, data }) {
      const db = await initDb();
      const clause = buildUpdateClause(data, ["model", "order"]);
      if (clause.sql) {
        runWrite(db, `UPDATE "ComboItem" SET ${clause.sql} WHERE id = ?`, [...clause.values, where.id]);
      }
      const updated = queryOne(db, 'SELECT * FROM "ComboItem" WHERE id = ?', [where.id]);
      if (!updated) throw new Error("ComboItem not found");
      return mapComboItem(updated);
    },
    async delete({ where }) {
      const db = await initDb();
      const existing = queryOne(db, 'SELECT * FROM "ComboItem" WHERE id = ?', [where.id]);
      runWrite(db, 'DELETE FROM "ComboItem" WHERE id = ?', [where.id]);
      return existing ? mapComboItem(existing) : null;
    }
  },
  chat: {
    async findMany({ orderBy } = {}) {
      const db = await initDb();
      const dir = orderBy?.updatedAt === "asc" ? "ASC" : "DESC";
      return queryAll(db, `SELECT * FROM "Chat" ORDER BY updatedAt ${dir}`).map((r) => mapChat(r));
    },
    async findUnique({ where }) {
      const db = await initDb();
      return mapChat(queryOne(db, 'SELECT * FROM "Chat" WHERE id = ?', [where.id]));
    },
    async create({ data }) {
      const db = await initDb();
      const id = data.id ?? randomUUID();
      const now = Date.now();
      runWrite(db, 'INSERT INTO "Chat" (id, title, createdAt, updatedAt) VALUES (?, ?, ?, ?)', [
        id,
        data.title || "New Chat",
        now,
        now
      ]);
      return mapChat(queryOne(db, 'SELECT * FROM "Chat" WHERE id = ?', [id]));
    },
    async update({ where, data }) {
      const db = await initDb();
      const now = Date.now();
      if (data.title !== void 0) {
        runWrite(db, 'UPDATE "Chat" SET title = ?, updatedAt = ? WHERE id = ?', [data.title, now, where.id]);
      } else {
        runWrite(db, 'UPDATE "Chat" SET updatedAt = ? WHERE id = ?', [now, where.id]);
      }
      const updated = mapChat(queryOne(db, 'SELECT * FROM "Chat" WHERE id = ?', [where.id]));
      if (!updated) throw new Error("Chat not found");
      return updated;
    },
    async delete({ where }) {
      const db = await initDb();
      const existing = mapChat(queryOne(db, 'SELECT * FROM "Chat" WHERE id = ?', [where.id]));
      runWrite(db, 'DELETE FROM "Message" WHERE chatId = ?', [where.id]);
      runWrite(db, 'DELETE FROM "Chat" WHERE id = ?', [where.id]);
      return existing;
    }
  },
  message: {
    async findMany({ where, orderBy } = {}) {
      const db = await initDb();
      const conds = [];
      const params = [];
      if (where?.chatId) {
        conds.push("chatId = ?");
        params.push(where.chatId);
      }
      const whereSql = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
      const dir = orderBy?.createdAt === "desc" ? "DESC" : "ASC";
      return queryAll(db, `SELECT * FROM "Message" ${whereSql} ORDER BY createdAt ${dir}`, params).map(mapMessage);
    },
    async create({ data }) {
      const db = await initDb();
      const id = data.id ?? randomUUID();
      const now = Date.now();
      runWrite(
        db,
        'INSERT INTO "Message" (id, role, content, files, chatId, createdAt) VALUES (?, ?, ?, ?, ?, ?)',
        [id, data.role, data.content, data.files ?? "[]", data.chatId, now]
      );
      runWrite(db, 'UPDATE "Chat" SET updatedAt = ? WHERE id = ?', [now, data.chatId]);
      return mapMessage(queryOne(db, 'SELECT * FROM "Message" WHERE id = ?', [id]));
    }
  },
  session: {
    async findUnique({ where }) {
      const db = await initDb();
      return mapSession(queryOne(db, 'SELECT * FROM "Session" WHERE token = ?', [where.token]));
    },
    async create({ data }) {
      const db = await initDb();
      const now = Date.now();
      runWrite(db, 'INSERT INTO "Session" (token, createdAt) VALUES (?, ?)', [data.token, now]);
      return mapSession(queryOne(db, 'SELECT * FROM "Session" WHERE token = ?', [data.token]));
    },
    async deleteMany({ where } = {}) {
      const db = await initDb();
      if (where?.token) {
        runWrite(db, 'DELETE FROM "Session" WHERE token = ?', [where.token]);
        return { count: db.getRowsModified() };
      }
      runWrite(db, 'DELETE FROM "Session"');
      return { count: db.getRowsModified() };
    }
  },
  async $disconnect() {
    if (dbInstance) {
      persist(dbInstance);
      dbInstance.close();
      dbInstance = null;
      initPromise = null;
    }
  }
};
var client_default = prisma;

// server/lib/auth-middleware.ts
import { randomBytes } from "crypto";
async function createToken() {
  const token = randomBytes(32).toString("hex");
  await client_default.session.create({ data: { token } });
  return token;
}
async function removeToken(token) {
  await client_default.session.deleteMany({ where: { token } });
}
function authMiddleware(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  const token = header.slice(7);
  client_default.session.findUnique({ where: { token } }).then((session) => {
    if (!session) return res.status(401).json({ error: "Unauthorized" });
    next();
  }).catch(next);
}

// server/routes/auth.ts
var router = Router();
router.post("/login", async (req, res) => {
  const { password } = req.body;
  if (!password) return res.status(400).json({ error: "Password required" });
  const config = await client_default.config.findUnique({ where: { id: "main" } });
  if (!config || !compareSync(password, config.password)) {
    return res.status(401).json({ error: "Invalid password" });
  }
  const token = await createToken();
  res.json({ token });
});
router.post("/logout", authMiddleware, async (_req, res) => {
  const header = _req.headers.authorization;
  const token = header.slice(7);
  await removeToken(token);
  res.json({ ok: true });
});
router.put("/password", authMiddleware, async (req, res) => {
  const { oldPassword, newPassword } = req.body;
  if (!oldPassword || !newPassword) {
    return res.status(400).json({ error: "oldPassword and newPassword required" });
  }
  if (newPassword.length < 4) {
    return res.status(400).json({ error: "New password must be at least 4 characters" });
  }
  const config = await client_default.config.findUnique({ where: { id: "main" } });
  if (!config || !compareSync(oldPassword, config.password)) {
    return res.status(401).json({ error: "Current password is incorrect" });
  }
  await client_default.config.update({
    where: { id: "main" },
    data: { password: hashSync2(newPassword, 10) }
  });
  res.json({ ok: true });
});
var auth_default = router;

// server/routes/config.ts
import { Router as Router2 } from "express";
var router2 = Router2();
router2.get("/settings", async (_req, res) => {
  const config = await client_default.config.findUnique({ where: { id: "main" } });
  res.json({
    cavemanMode: config?.cavemanMode ?? false,
    cacheEnabled: config?.cacheEnabled ?? false,
    cacheTTL: config?.cacheTTL ?? 300,
    avatarUrl: config?.avatarUrl ?? "",
    themeMode: config?.themeMode ?? "dark",
    themeAccent: config?.themeAccent ?? "indigo",
    workingDir: config?.workingDir ?? ""
  });
});
router2.use(authMiddleware);
router2.get("/providers", async (_req, res) => {
  const providers = await client_default.provider.findMany();
  res.json(providers);
});
router2.post("/providers", async (req, res) => {
  const { id, name, baseUrl, apiKey, selectedModel, isActive } = req.body;
  if (!id || !name || !baseUrl) {
    return res.status(400).json({ error: "id, name, and baseUrl required" });
  }
  const existing = await client_default.provider.findUnique({ where: { id } });
  if (existing) {
    return res.status(409).json({ error: "Provider with this ID already exists" });
  }
  const provider = await client_default.provider.create({
    data: {
      id,
      name,
      baseUrl,
      apiKey: apiKey || "",
      selectedModel: selectedModel || "",
      isActive: isActive ?? false
    }
  });
  if (isActive) {
    await client_default.provider.updateMany({ where: { isActive: true, id: { not: provider.id } }, data: { isActive: false } });
  }
  res.json(provider);
});
router2.put("/providers/:id", async (req, res) => {
  const { id } = req.params;
  const { apiKey, selectedModel, isActive } = req.body;
  const data = {};
  if (apiKey !== void 0) data.apiKey = apiKey;
  if (selectedModel !== void 0) data.selectedModel = selectedModel;
  if (isActive !== void 0) {
    if (isActive) {
      await client_default.provider.updateMany({ where: { isActive: true }, data: { isActive: false } });
    }
    data.isActive = isActive;
  }
  const provider = await client_default.provider.update({ where: { id }, data });
  res.json(provider);
});
router2.get("/providers/:id/models", async (req, res) => {
  const { id } = req.params;
  const provider = await client_default.provider.findUnique({ where: { id } });
  if (!provider) return res.status(404).json({ error: "Provider not found" });
  try {
    const url = `${provider.baseUrl}/models`;
    const headers = { "Content-Type": "application/json" };
    if (provider.apiKey) headers["Authorization"] = `Bearer ${provider.apiKey}`;
    const r = await fetch(url, { headers });
    if (!r.ok) {
      if (id === "openrouter") {
        const r2 = await fetch("https://openrouter.ai/api/v1/models");
        if (r2.ok) {
          const data2 = await r2.json();
          return res.json(data2.data?.map((m) => m.id) || data2.data?.map((m) => m.slug) || []);
        }
      }
      return res.json([]);
    }
    const data = await r.json();
    const models = data.data?.map((m) => m.id) || data.models?.map((m) => m.id) || Object.keys(data);
    res.json(models);
  } catch {
    res.json([]);
  }
});
router2.post("/providers/:id/test", async (req, res) => {
  const { id } = req.params;
  const provider = await client_default.provider.findUnique({ where: { id } });
  if (!provider) return res.status(404).json({ error: "Provider not found" });
  try {
    if (id === "anthropic") {
      const r = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-api-key": provider.apiKey, "anthropic-version": "2023-06-01" },
        body: JSON.stringify({ model: provider.selectedModel, max_tokens: 10, messages: [{ role: "user", content: "ping" }] })
      });
      if (!r.ok) throw new Error(await r.text());
    } else if (id === "google") {
      const r = await fetch(`${provider.baseUrl}/models/${provider.selectedModel}:generateContent?key=${provider.apiKey}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: "ping" }] }] })
      });
      if (!r.ok) throw new Error(await r.text());
    } else {
      const r = await fetch(`${provider.baseUrl}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${provider.apiKey}` },
        body: JSON.stringify({ model: provider.selectedModel, messages: [{ role: "user", content: "ping" }], max_tokens: 10 })
      });
      if (!r.ok) throw new Error(await r.text());
    }
    res.json({ ok: true, message: "Connection successful" });
  } catch (e) {
    res.json({ ok: false, message: e.message });
  }
});
router2.get("/personality", async (_req, res) => {
  const personality = await client_default.personality.findUnique({ where: { id: "main" } });
  res.json(personality);
});
router2.put("/personality", async (req, res) => {
  const { systemPrompt, temperature, maxTokens, topP, frequencyPenalty, activePreset } = req.body;
  const data = {};
  if (systemPrompt !== void 0) data.systemPrompt = systemPrompt;
  if (temperature !== void 0) data.temperature = temperature;
  if (maxTokens !== void 0) data.maxTokens = maxTokens;
  if (topP !== void 0) data.topP = topP;
  if (frequencyPenalty !== void 0) data.frequencyPenalty = frequencyPenalty;
  if (activePreset !== void 0) data.activePreset = activePreset;
  const personality = await client_default.personality.update({ where: { id: "main" }, data });
  res.json(personality);
});
router2.put("/settings", async (req, res) => {
  const { cavemanMode, cacheEnabled, cacheTTL, avatarUrl, themeMode, themeAccent, workingDir } = req.body;
  const data = {};
  if (cavemanMode !== void 0) data.cavemanMode = cavemanMode;
  if (cacheEnabled !== void 0) data.cacheEnabled = cacheEnabled;
  if (cacheTTL !== void 0) data.cacheTTL = cacheTTL;
  if (avatarUrl !== void 0) data.avatarUrl = avatarUrl;
  if (themeMode !== void 0) data.themeMode = themeMode;
  if (themeAccent !== void 0) data.themeAccent = themeAccent;
  if (workingDir !== void 0) data.workingDir = workingDir;
  const config = await client_default.config.update({ where: { id: "main" }, data });
  res.json({
    cavemanMode: config.cavemanMode,
    cacheEnabled: config.cacheEnabled,
    cacheTTL: config.cacheTTL,
    avatarUrl: config.avatarUrl,
    themeMode: config.themeMode,
    themeAccent: config.themeAccent,
    workingDir: config.workingDir
  });
});
var config_default = router2;

// server/routes/tunnel.ts
import { Router as Router3 } from "express";

// server/lib/tunnel.ts
import { spawn, execSync } from "child_process";
var tunnelProcess = null;
function checkCloudflared() {
  try {
    const out = execSync("which cloudflared 2>/dev/null || command -v cloudflared 2>/dev/null", { encoding: "utf-8" });
    return out.trim() || null;
  } catch {
    return null;
  }
}
function getTunnelStatus() {
  return { running: tunnelProcess !== null && !tunnelProcess.killed };
}
async function getTunnelUrl() {
  const config = await client_default.config.findUnique({ where: { id: "main" } });
  return config?.tunnelUrl ?? "";
}
function startTunnel(port) {
  if (tunnelProcess && !tunnelProcess.killed) throw new Error("Tunnel already running");
  const cloudflaredPath = checkCloudflared();
  if (!cloudflaredPath) {
    throw new Error("cloudflared not found. Install it: npm install -g cloudflared");
  }
  return new Promise((resolve, reject) => {
    const proc = spawn(cloudflaredPath, ["tunnel", "--url", `http://localhost:${port}`], {
      stdio: ["ignore", "pipe", "pipe"]
    });
    let resolved = false;
    const handleOutput = (data) => {
      const output = data.toString();
      const match = output.match(/https:\/\/[a-zA-Z0-9-]+\.trycloudflare\.com/);
      if (match && !resolved) {
        resolved = true;
        const url = match[0];
        client_default.config.update({ where: { id: "main" }, data: { tunnelUrl: url } }).catch(() => {
        });
        resolve(url);
      }
    };
    proc.stdout?.on("data", handleOutput);
    proc.stderr?.on("data", handleOutput);
    proc.on("error", (err) => {
      if (!resolved) reject(err);
    });
    proc.on("exit", (code) => {
      tunnelProcess = null;
      if (!resolved && code !== null) reject(new Error(`cloudflared exited with code ${code}`));
    });
    tunnelProcess = proc;
  });
}
function stopTunnel() {
  if (tunnelProcess && !tunnelProcess.killed) {
    tunnelProcess.kill("SIGTERM");
    tunnelProcess = null;
  }
}

// server/routes/tunnel.ts
var router3 = Router3();
router3.use(authMiddleware);
router3.get("/status", async (_req, res) => {
  const status = getTunnelStatus();
  const url = await getTunnelUrl();
  res.json({ ...status, url });
});
router3.post("/start", async (_req, res) => {
  try {
    const config = await client_default.config.findUnique({ where: { id: "main" } });
    const port = config?.tunnelPort ?? (Number(process.env.PORT) || 3e3);
    const url = await startTunnel(port);
    res.json({ running: true, url });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});
router3.post("/stop", (_req, res) => {
  stopTunnel();
  res.json({ running: false, url: "" });
});
var tunnel_default = router3;

// server/routes/chat.ts
import { Router as Router5 } from "express";

// server/lib/tools.ts
import { readFile, writeFile, readdir, unlink, stat } from "fs/promises";
import { join, isAbsolute } from "path";
var TOOL_DEFINITIONS = [
  {
    type: "function",
    function: {
      name: "read_file",
      description: "Read the contents of a file. Returns the full file content as a string.",
      parameters: {
        type: "object",
        properties: { path: { type: "string", description: "File path (relative to working directory or absolute)" } },
        required: ["path"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "write_file",
      description: "Write content to a file. Creates the file if it does not exist, overwrites if it does.",
      parameters: {
        type: "object",
        properties: {
          path: { type: "string", description: "File path" },
          content: { type: "string", description: "File content" }
        },
        required: ["path", "content"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "edit_file",
      description: "Edit a file by finding oldString and replacing it with newString. Use for targeted edits.",
      parameters: {
        type: "object",
        properties: {
          path: { type: "string", description: "File path" },
          oldString: { type: "string", description: "Text to find in the file" },
          newString: { type: "string", description: "Text to replace it with" }
        },
        required: ["path", "oldString", "newString"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "list_dir",
      description: "List files and directories in a directory. Returns entries with name, type (file/dir), and size.",
      parameters: {
        type: "object",
        properties: { path: { type: "string", description: "Directory path" } },
        required: ["path"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "delete_file",
      description: "Permanently delete a file.",
      parameters: {
        type: "object",
        properties: { path: { type: "string", description: "File path to delete" } },
        required: ["path"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "web_search",
      description: "Search the web for current information. Use this when you need recent news, facts, or any information that might be beyond your knowledge cutoff.",
      parameters: {
        type: "object",
        properties: { query: { type: "string", description: "The search query" } },
        required: ["query"]
      }
    }
  }
];
async function resolvePath(input) {
  const config = await client_default.config.findUnique({ where: { id: "main" } });
  const wd = config?.workingDir || process.cwd();
  const resolved = isAbsolute(input) ? input : join(wd, input);
  const resolvedWd = join(wd, ".");
  if (!resolved.startsWith(resolvedWd)) {
    throw new Error(`Access denied: path "${input}" is outside working directory "${wd}"`);
  }
  return resolved;
}
async function executeTool(name, args) {
  switch (name) {
    case "read_file": {
      const path3 = await resolvePath(args.path);
      return await readFile(path3, "utf-8");
    }
    case "write_file": {
      const path3 = await resolvePath(args.path);
      await writeFile(path3, args.content, "utf-8");
      return `File written: ${args.path}`;
    }
    case "edit_file": {
      const path3 = await resolvePath(args.path);
      const content = await readFile(path3, "utf-8");
      if (!content.includes(args.oldString)) {
        throw new Error(`Could not find "${args.oldString}" in ${args.path}`);
      }
      const updated = content.replace(args.oldString, args.newString);
      await writeFile(path3, updated, "utf-8");
      return `Edited ${args.path}: replaced ${args.oldString.length} chars with ${args.newString.length} chars`;
    }
    case "list_dir": {
      const path3 = await resolvePath(args.path);
      const entries = await readdir(path3, { withFileTypes: true });
      const items = await Promise.all(
        entries.map(async (entry) => {
          try {
            const s = await stat(join(path3, entry.name));
            return { name: entry.name, type: entry.isDirectory() ? "dir" : "file", size: s.size };
          } catch {
            return { name: entry.name, type: entry.isDirectory() ? "dir" : "file", size: 0 };
          }
        })
      );
      return items.map((i) => `${i.type === "dir" ? "[DIR]" : "[FILE]"} ${i.name}${i.type === "file" ? ` (${i.size} bytes)` : ""}`).join("\n");
    }
    case "delete_file": {
      const path3 = await resolvePath(args.path);
      await unlink(path3);
      return `Deleted: ${args.path}`;
    }
    case "web_search":
      return await webSearch(args.query);
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}
async function webSearch(query) {
  const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`;
  const res = await fetch(url, {
    headers: { "User-Agent": "Veltrix/1.0" }
  });
  if (!res.ok) throw new Error(`Search failed: ${res.status}`);
  const data = await res.json();
  const parts = [];
  if (data.AbstractText) {
    parts.push(`**${data.Heading || query}**`);
    parts.push(data.AbstractText);
    if (data.AbstractURL) parts.push(`Source: ${data.AbstractURL}`);
  }
  if (data.RelatedTopics?.length) {
    const results = data.RelatedTopics.slice(0, 8).flatMap(
      (t) => t.Topics ? t.Topics.slice(0, 3) : [t]
    );
    if (results.length) {
      if (parts.length) parts.push("");
      parts.push("**Search Results:**");
      for (const r of results.slice(0, 8)) {
        parts.push(`- ${r.Text}${r.FirstURL ? ` (${r.FirstURL})` : ""}`);
      }
    }
  }
  return parts.length > 0 ? parts.join("\n") : "No results found. Try a different query.";
}

// server/lib/ai.ts
async function* streamChat(messages) {
  const provider = await client_default.provider.findFirst({ where: { isActive: true } });
  if (!provider) {
    yield { type: "error", error: "No active provider" };
    return;
  }
  if (!provider.apiKey) {
    yield { type: "error", error: "API key not set for " + provider.name };
    return;
  }
  const personality = await client_default.personality.findUnique({ where: { id: "main" } });
  if (!personality) {
    yield { type: "error", error: "Personality not found" };
    return;
  }
  const skills = await client_default.skill.findMany({ where: { enabled: true } });
  const skillsPrompt = skills.map((s) => s.systemPrompt).filter(Boolean).join("\n\n");
  let systemPrompt = personality.systemPrompt && personality.systemPrompt !== "You are a helpful AI assistant." ? personality.systemPrompt : void 0;
  if (systemPrompt && skillsPrompt) systemPrompt += "\n\n" + skillsPrompt;
  else if (skillsPrompt) systemPrompt = skillsPrompt;
  const messagesWithFile = await attachFiles(messages);
  const chatMsgs = messagesWithFile.filter((m) => m.role !== "system");
  if (provider.id === "anthropic") {
    yield* streamAnthropic(chatMsgs, provider.selectedModel, provider.apiKey, systemPrompt, personality);
    return;
  }
  if (provider.id === "google") {
    yield* streamGemini(chatMsgs, provider.selectedModel, provider.apiKey, provider.baseUrl, systemPrompt, personality);
    return;
  }
  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${provider.apiKey}`
  };
  if (provider.id === "openrouter") {
    headers["HTTP-Referer"] = "https://veltrix.app";
    headers["X-Title"] = "Veltrix";
  }
  const msgs = systemPrompt ? [{ role: "system", content: systemPrompt }, ...chatMsgs] : [...chatMsgs];
  while (true) {
    const body = {
      model: provider.selectedModel,
      messages: msgs,
      tools: TOOL_DEFINITIONS,
      stream: false,
      temperature: personality.temperature,
      max_tokens: personality.maxTokens,
      top_p: personality.topP,
      frequency_penalty: personality.frequencyPenalty
    };
    const res = await fetch(`${provider.baseUrl}/chat/completions`, {
      method: "POST",
      headers,
      body: JSON.stringify(body)
    });
    if (!res.ok) {
      yield { type: "error", error: `API Error: ${await res.text()}` };
      return;
    }
    const data = await res.json();
    const choice = data.choices?.[0];
    const msg = choice?.message;
    if (msg?.tool_calls && msg.tool_calls.length > 0) {
      for (const tc of msg.tool_calls) {
        const args = safeJSONParse(tc.function.arguments);
        yield { type: "tool_call", id: tc.id, tool: tc.function.name, args };
        let toolResult;
        let toolOk = true;
        try {
          toolResult = await executeTool(tc.function.name, args);
        } catch (err) {
          toolResult = `Error: ${err.message}`;
          toolOk = false;
        }
        yield { type: "tool_result", id: tc.id, ok: toolOk, result: toolOk ? toolResult : void 0, error: toolOk ? void 0 : toolResult };
        msgs.push({ role: "assistant", content: null, tool_calls: [tc] });
        msgs.push({ role: "tool", tool_call_id: tc.id, content: toolResult });
      }
    } else {
      const streamBody = {
        model: provider.selectedModel,
        messages: msgs,
        stream: true,
        temperature: personality.temperature,
        max_tokens: personality.maxTokens,
        top_p: personality.topP,
        frequency_penalty: personality.frequencyPenalty
      };
      const streamRes = await fetch(`${provider.baseUrl}/chat/completions`, {
        method: "POST",
        headers,
        body: JSON.stringify(streamBody)
      });
      if (!streamRes.ok) {
        yield { type: "error", error: `API Error: ${await streamRes.text()}` };
        return;
      }
      yield* readStreamToEvents(streamRes);
      break;
    }
  }
}
async function attachFiles(messages) {
  return messages.map((msg) => {
    if (msg.file) {
      const { name, type, base64 } = msg.file;
      const dataUrl = `data:${type};base64,${base64}`;
      if (type.startsWith("image/")) {
        return {
          role: msg.role,
          content: [
            { type: "text", text: msg.content || `[File: ${name}]` },
            { type: "image_url", image_url: { url: dataUrl } }
          ]
        };
      }
      return {
        ...msg,
        content: msg.content || `[Attached file: ${name}]

${base64.slice(0, 1e3)}...`
      };
    }
    return msg;
  });
}
async function* streamAnthropic(messages, model, apiKey, systemPrompt, personality) {
  const body = {
    model,
    max_tokens: personality.maxTokens,
    temperature: personality.temperature,
    top_p: personality.topP,
    stream: true,
    messages
  };
  if (systemPrompt) body.system = systemPrompt;
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
    body: JSON.stringify(body)
  });
  if (!res.ok) {
    yield { type: "error", error: `Anthropic Error: ${await res.text()}` };
    return;
  }
  yield* readStreamToEvents(res);
}
async function* streamGemini(messages, model, apiKey, baseUrl, systemPrompt, personality) {
  const contents = messages.map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: typeof m.content === "string" ? [{ text: m.content }] : m.content
  }));
  const body = {
    contents,
    generationConfig: { temperature: personality.temperature, maxOutputTokens: personality.maxTokens, topP: personality.topP }
  };
  if (systemPrompt) body.system_instruction = { parts: [{ text: systemPrompt }] };
  const res = await fetch(`${baseUrl}/models/${model}:streamGenerateContent?alt=sse&key=${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  if (!res.ok) {
    yield { type: "error", error: `Gemini Error: ${await res.text()}` };
    return;
  }
  yield* readStreamToEvents(res);
}
async function* readStreamToEvents(res) {
  const reader = res.body?.getReader();
  if (!reader) {
    yield { type: "error", error: "No response body" };
    return;
  }
  const decoder = new TextDecoder();
  let buffer = "";
  let accumulated = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.startsWith("data: ")) continue;
      const data = line.slice(6).trim();
      if (data === "[DONE]") return;
      try {
        const json = JSON.parse(data);
        const raw = json.choices?.[0]?.delta?.content || json.delta?.text || json.candidates?.[0]?.content?.parts?.[0]?.text || "";
        if (!raw) continue;
        const d = raw.startsWith(accumulated) ? raw.slice(accumulated.length) : raw;
        accumulated += d;
        if (d) yield { type: "content", content: d };
      } catch {
      }
    }
  }
}
function safeJSONParse(s) {
  try {
    return JSON.parse(s);
  } catch {
    return {};
  }
}

// server/routes/stats.ts
import { Router as Router4 } from "express";
var SERVER_START = Date.now();
var totalTokensIn = 0;
var totalTokensOut = 0;
var minBuckets = [];
function recordTokens(inTokens, outTokens) {
  totalTokensIn += inTokens;
  totalTokensOut += outTokens;
  const now = Date.now();
  const bucket = minBuckets.find((b) => now - b.time < 6e4);
  if (bucket) {
    bucket.in += inTokens;
    bucket.out += outTokens;
  } else minBuckets.push({ time: now, in: inTokens, out: outTokens });
}
setInterval(() => {
  const cutoff = Date.now() - 36e5;
  for (let i = minBuckets.length - 1; i >= 0; i--) {
    if (minBuckets[i].time < cutoff) minBuckets.splice(i, 1);
  }
}, 6e4);
var router4 = Router4();
router4.use(authMiddleware);
router4.get("/tokens", (_req, res) => {
  const hourlyTotal = minBuckets.reduce((a, b) => ({ in: a.in + b.in, out: a.out + b.out }), { in: 0, out: 0 });
  res.json({ totalTokensIn, totalTokensOut, hourly: hourlyTotal });
});
router4.get("/token-history", (_req, res) => {
  res.json(minBuckets.slice(-30));
});
router4.get("/uptime", (_req, res) => {
  res.json({ start: SERVER_START, uptime: Date.now() - SERVER_START });
});
var stats_default = router4;

// server/lib/cache.ts
import crypto from "crypto";
function hashMessages(messages) {
  const str = JSON.stringify(messages);
  return crypto.createHash("sha256").update(str).digest("hex");
}
async function getCachedResponse(hash) {
  const cached = await client_default.cache.findUnique({ where: { id: hash } });
  if (!cached) return null;
  if (Date.now() > cached.expiresAt.getTime()) {
    await client_default.cache.delete({ where: { id: hash } });
    return null;
  }
  return cached.response;
}
async function setCachedResponse(hash, response, model, ttl) {
  const expiresAt = new Date(Date.now() + ttl * 1e3);
  await client_default.cache.upsert({
    where: { id: hash },
    update: { response, model, expiresAt },
    create: { id: hash, response, model, expiresAt }
  });
}

// server/routes/chat.ts
var router5 = Router5();
router5.post("/stream", async (req, res) => {
  let { messages, chatId } = req.body;
  if (!messages || !Array.isArray(messages)) {
    return res.status(400).json({ error: "messages array required" });
  }
  const config = await client_default.config.findUnique({ where: { id: "main" } });
  const cacheEnabled = config?.cacheEnabled ?? false;
  const cacheTTL = config?.cacheTTL ?? 300;
  const cavemanMode = config?.cavemanMode ?? false;
  if (cavemanMode) {
    messages = [
      { role: "system", content: 'You are a caveman. Speak only in short, simple caveman language. Use grunts, single words, and very basic sentences. Keep responses under 50 words. Example: "Me help you. You ask question. Me answer good."' },
      ...messages
    ];
  }
  const cacheKey = hashMessages(messages);
  if (cacheEnabled) {
    const cached = await getCachedResponse(cacheKey);
    if (cached) {
      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("X-Cache", "HIT");
      res.write(`data: ${JSON.stringify({ type: "content", content: cached })}

`);
      res.write("data: [DONE]\n\n");
      const inputTokens = Math.ceil(JSON.stringify(messages).length / 4);
      const outputTokens = Math.ceil(cached.length / 4);
      recordTokens(inputTokens, outputTokens);
      return res.end();
    }
  }
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  if (cacheEnabled) res.setHeader("X-Cache", "MISS");
  let fullResponse = "";
  const lastUserMsg = messages.filter((m) => m.role === "user").pop();
  const userContent = typeof lastUserMsg?.content === "string" ? lastUserMsg.content : "";
  if (chatId) {
    const chat = await client_default.chat.findUnique({ where: { id: chatId } });
    if (chat && chat.title === "New Chat" && userContent) {
      await client_default.chat.update({
        where: { id: chatId },
        data: { title: userContent.slice(0, 80) }
      });
    }
    const fileMeta = lastUserMsg?.file ? [{ name: lastUserMsg.file.name, type: lastUserMsg.file.type }] : req.body.files || [];
    await client_default.message.create({
      data: { role: "user", content: userContent, files: JSON.stringify(fileMeta), chatId }
    });
  }
  try {
    for await (const event of streamChat(messages)) {
      if (event.type === "content") {
        fullResponse += event.content;
        res.write(`data: ${JSON.stringify({ type: "content", content: event.content })}

`);
      } else if (event.type === "tool_call") {
        res.write(`data: ${JSON.stringify({ type: "tool_call", id: event.id, tool: event.tool, args: event.args })}

`);
      } else if (event.type === "tool_result") {
        res.write(`data: ${JSON.stringify({ type: "tool_result", id: event.id, ok: event.ok, result: event.result, error: event.error })}

`);
      } else if (event.type === "error") {
        res.write(`data: ${JSON.stringify({ type: "error", error: event.error })}

`);
        break;
      }
    }
    const inputChars = messages.reduce((s, m) => s + (typeof m.content === "string" ? m.content.length : JSON.stringify(m.content).length), 0);
    const inputTokens = Math.ceil(inputChars / 4);
    const outputTokens = Math.ceil(fullResponse.length / 4);
    recordTokens(inputTokens, outputTokens);
    if (cacheEnabled && fullResponse) {
      const activeProvider = await client_default.provider.findFirst({ where: { isActive: true } });
      setCachedResponse(cacheKey, fullResponse, activeProvider?.selectedModel || "unknown", cacheTTL);
    }
    if (chatId && fullResponse) {
      await client_default.message.create({
        data: { role: "assistant", content: fullResponse, files: "[]", chatId }
      });
    }
    res.write("data: [DONE]\n\n");
  } catch (e) {
    res.write(`data: ${JSON.stringify({ type: "error", error: e.message })}

`);
  } finally {
    res.end();
  }
});
var chat_default = router5;

// server/routes/skills.ts
import { Router as Router6 } from "express";
var router6 = Router6();
router6.use(authMiddleware);
router6.get("/", async (_req, res) => {
  const skills = await client_default.skill.findMany({ orderBy: { name: "asc" } });
  res.json(skills);
});
router6.put("/:id", async (req, res) => {
  const { id } = req.params;
  const { enabled, name, description, systemPrompt, icon } = req.body;
  const data = {};
  if (enabled !== void 0) data.enabled = enabled;
  if (name !== void 0) data.name = name;
  if (description !== void 0) data.description = description;
  if (systemPrompt !== void 0) data.systemPrompt = systemPrompt;
  if (icon !== void 0) data.icon = icon;
  const skill = await client_default.skill.update({ where: { id }, data });
  res.json(skill);
});
router6.post("/", async (req, res) => {
  const { name, description, systemPrompt, icon } = req.body;
  if (!name) return res.status(400).json({ error: "Name is required" });
  const id = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
  const skill = await client_default.skill.create({
    data: { id, name, description: description || "", systemPrompt: systemPrompt || "", icon: icon || "Lightbulb", enabled: false }
  });
  res.json(skill);
});
router6.put("/:id/toggle", async (req, res) => {
  const { id } = req.params;
  const current = await client_default.skill.findUnique({ where: { id } });
  if (!current) return res.status(404).json({ error: "Skill not found" });
  const skill = await client_default.skill.update({ where: { id }, data: { enabled: !current.enabled } });
  res.json(skill);
});
router6.post("/install", async (req, res) => {
  const { repo } = req.body;
  if (!repo) return res.status(400).json({ error: "repo is required" });
  try {
    const url = `https://raw.githubusercontent.com/${repo}/main/SKILL.md`;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Failed to fetch SKILL.md from ${repo}`);
    const text = await response.text();
    const lines = text.split("\n");
    const titleMatch = text.match(/^#\s+(.+)/m);
    let name = repo.split("/").pop() || "Untitled";
    let systemPrompt = text;
    let description = "";
    if (titleMatch) {
      name = titleMatch[1].trim();
      const titleIndex = lines.findIndex((l) => l.startsWith("# "));
      const contentLines = lines.slice(titleIndex + 1).filter((l) => l.trim());
      systemPrompt = contentLines.join("\n");
      if (contentLines[0] && !contentLines[0].startsWith("#")) {
        description = contentLines[0].slice(0, 120);
      }
    }
    const id = repo.replace("/", "-").toLowerCase();
    const skill = await client_default.skill.upsert({
      where: { id },
      update: { name, description, systemPrompt },
      create: { id, name, description: description || "", systemPrompt: systemPrompt || "", icon: "Lightbulb", enabled: false }
    });
    res.json(skill);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});
var skills_default = router6;

// server/routes/combos.ts
import { Router as Router7 } from "express";
var router7 = Router7();
router7.use(authMiddleware);
router7.get("/", async (_req, res) => {
  const combos = await client_default.combo.findMany({
    include: { items: { orderBy: { order: "asc" } } },
    orderBy: { name: "asc" }
  });
  res.json(combos);
});
router7.post("/", async (req, res) => {
  const { name } = req.body;
  if (!name) return res.status(400).json({ error: "Name is required" });
  const id = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") + "-" + Date.now();
  const combo = await client_default.combo.create({
    data: { id, name },
    include: { items: true }
  });
  res.json(combo);
});
router7.put("/:id", async (req, res) => {
  const { id } = req.params;
  const { name } = req.body;
  if (!name) return res.status(400).json({ error: "Name is required" });
  const combo = await client_default.combo.update({
    where: { id },
    data: { name },
    include: { items: { orderBy: { order: "asc" } } }
  });
  res.json(combo);
});
router7.delete("/:id", async (req, res) => {
  await client_default.combo.delete({ where: { id: req.params.id } });
  res.json({ ok: true });
});
router7.post("/:id/items", async (req, res) => {
  const { id } = req.params;
  const { model } = req.body;
  if (!model) return res.status(400).json({ error: "Model is required" });
  const count = await client_default.comboItem.count({ where: { comboId: id } });
  await client_default.comboItem.create({
    data: { model, comboId: id, order: count }
  });
  const combo = await client_default.combo.findUnique({
    where: { id },
    include: { items: { orderBy: { order: "asc" } } }
  });
  res.json(combo);
});
router7.delete("/:id/items/:itemId", async (req, res) => {
  await client_default.comboItem.delete({ where: { id: req.params.itemId } });
  const combo = await client_default.combo.findUnique({
    where: { id: req.params.id },
    include: { items: { orderBy: { order: "asc" } } }
  });
  res.json(combo);
});
router7.put("/:id/items/:itemId", async (req, res) => {
  const { model } = req.body;
  await client_default.comboItem.update({
    where: { id: req.params.itemId },
    data: { model }
  });
  const combo = await client_default.combo.findUnique({
    where: { id: req.params.id },
    include: { items: { orderBy: { order: "asc" } } }
  });
  res.json(combo);
});
router7.put("/:id/items/reorder", async (req, res) => {
  const { items } = req.body;
  if (!Array.isArray(items)) return res.status(400).json({ error: "items array required" });
  for (let i = 0; i < items.length; i++) {
    await client_default.comboItem.update({
      where: { id: items[i] },
      data: { order: i }
    });
  }
  const combo = await client_default.combo.findUnique({
    where: { id: req.params.id },
    include: { items: { orderBy: { order: "asc" } } }
  });
  res.json(combo);
});
var combos_default = router7;

// server/routes/community-skills.ts
import { Router as Router8 } from "express";
var COMMUNITY_SKILLS = [
  { id: "find-skills", name: "Find Skills", repo: "vercel-labs/skills", description: "Discover and install agent skills from the skills.sh directory", installs: "2.1M" },
  { id: "frontend-design", name: "Frontend Design", repo: "anthropics/skills", description: "Design and implement beautiful frontend interfaces", installs: "571K" },
  { id: "react-best-practices", name: "React Best Practices", repo: "vercel-labs/agent-skills", description: "React performance optimization guidelines from Vercel Engineering", installs: "491K" },
  { id: "agent-browser", name: "Agent Browser", repo: "vercel-labs/agent-browser", description: "Browser automation and web interaction for AI agents", installs: "469K" },
  { id: "web-design-guidelines", name: "Web Design Guidelines", repo: "vercel-labs/agent-skills", description: "Review UI code for web interface guidelines compliance", installs: "405K" },
  { id: "caveman", name: "Caveman", repo: "juliusbrussee/caveman", description: "Make your AI agent speak like a caveman", installs: "269K" },
  { id: "brainstorming", name: "Brainstorming", repo: "obra/superpowers", description: "Explore user intent, requirements and design before implementation", installs: "234K" },
  { id: "systematic-debugging", name: "Systematic Debugging", repo: "obra/superpowers", description: "Systematic approach to debugging and bug fixing", installs: "153K" },
  { id: "writing-plans", name: "Writing Plans", repo: "obra/superpowers", description: "Create implementation plans for complex multi-step tasks", installs: "152K" },
  { id: "test-driven-development", name: "Test-Driven Development", repo: "obra/superpowers", description: "Write tests before implementation code for any feature", installs: "135K" },
  { id: "seo-audit", name: "SEO Audit", repo: "coreyhaines31/marketingskills", description: "Audit websites for SEO best practices and improvements", installs: "142K" },
  { id: "supabase", name: "Supabase", repo: "supabase/agent-skills", description: "Supabase integration and best practices for agents", installs: "132K" },
  { id: "tdd", name: "TDD", repo: "mattpocock/skills", description: "Test-driven development workflow for TypeScript", installs: "277K" },
  { id: "teach", name: "Teach", repo: "mattpocock/skills", description: "Teach concepts effectively with examples and explanations", installs: "90K" }
];
var router8 = Router8();
router8.use(authMiddleware);
router8.get("/", (_req, res) => {
  res.json(COMMUNITY_SKILLS);
});
var community_skills_default = router8;

// server/routes/chats.ts
import { Router as Router9 } from "express";
var router9 = Router9();
router9.use(authMiddleware);
router9.get("/", async (_req, res) => {
  const chats = await client_default.chat.findMany({
    orderBy: { updatedAt: "desc" },
    select: { id: true, title: true, updatedAt: true, createdAt: true }
  });
  res.json(chats);
});
router9.post("/", async (req, res) => {
  const { title } = req.body;
  const chat = await client_default.chat.create({
    data: { title: title || "New Chat" }
  });
  res.json(chat);
});
router9.put("/:id", async (req, res) => {
  const { id } = req.params;
  const { title } = req.body;
  if (!title) return res.status(400).json({ error: "title required" });
  const chat = await client_default.chat.update({ where: { id }, data: { title } });
  res.json(chat);
});
router9.delete("/:id", async (req, res) => {
  const { id } = req.params;
  await client_default.chat.delete({ where: { id } });
  res.json({ ok: true });
});
router9.get("/:id/messages", async (req, res) => {
  const { id } = req.params;
  const messages = await client_default.message.findMany({
    where: { chatId: id },
    orderBy: { createdAt: "asc" }
  });
  res.json(messages);
});
var chats_default = router9;

// server/index.ts
var __dirname2 = path2.dirname(fileURLToPath2(import.meta.url));
var app = express();
var PORT = Number(process.env.PORT) || 3e3;
app.use(cors());
app.use(express.json({ limit: "50mb" }));
app.get("/api/health", (_req, res) => {
  res.json({ ok: true, db: "sqlite-wasm", port: PORT });
});
app.use("/api/auth", auth_default);
app.use("/api/config", config_default);
app.use("/api/skills", skills_default);
app.use("/api/combos", combos_default);
app.use("/api/community-skills", community_skills_default);
app.use("/api/chats", chats_default);
app.use("/api/tunnel", tunnel_default);
app.use("/api/chat", chat_default);
app.use("/api/stats", stats_default);
var distPath = path2.resolve(__dirname2, "../dist");
app.use(express.static(distPath));
app.get("/{*path}", (_req, res) => {
  res.sendFile(path2.join(distPath, "index.html"));
});
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: err.message || "Internal server error" });
});
initDb().then(() => {
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Veltrix server running on http://0.0.0.0:${PORT}`);
  });
}).catch((err) => {
  console.error("Failed to initialize SQLite database:", err);
  process.exit(1);
});
