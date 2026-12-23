// In-memory stand-in for the Firestore Admin API, for the money golden-master tests only
// (scripts/money-golden). Nothing here talks to a network or writes a file: every read comes from
// the fixture data seeded by the harness, every write stays in memory and is logged in `writes` so
// a case can show what checkout would have saved.

const clone = (v) => {
  try {
    return structuredClone(v);
  } catch {
    return v;
  }
};

const getPath = (obj, field) => String(field).split(".").reduce((o, k) => (o == null ? undefined : o[k]), obj);

function matches(data, [field, op, value]) {
  const v = field && typeof field === "object" && field.__docId ? undefined : getPath(data, field);
  switch (op) {
    case "==": return v === value;
    case "!=": return v !== value;
    case "<": return v < value;
    case "<=": return v <= value;
    case ">": return v > value;
    case ">=": return v >= value;
    case "in": return Array.isArray(value) && value.includes(v);
    case "not-in": return Array.isArray(value) && !value.includes(v);
    case "array-contains": return Array.isArray(v) && v.includes(value);
    case "array-contains-any": return Array.isArray(v) && Array.isArray(value) && value.some((x) => v.includes(x));
    default: throw new Error(`fake-db: unsupported where op ${op}`);
  }
}

function snapOf(db, path, id) {
  const raw = db.store.get(`${path}/${id}`);
  return {
    id,
    exists: raw !== undefined,
    ref: new DocRef(db, path, id),
    data: () => (raw === undefined ? undefined : clone(raw)),
    get: (field) => (raw === undefined ? undefined : clone(getPath(raw, field))),
  };
}

class Query {
  constructor(db, path, filters = [], max = null) {
    this.db = db;
    this.path = path;
    this.filters = filters;
    this.max = max;
  }
  where(field, op, value) { return new Query(this.db, this.path, [...this.filters, [field, op, value]], this.max); }
  limit(n) { return new Query(this.db, this.path, this.filters, n); }
  orderBy() { return this; }
  select() { return this; }
  async get() {
    const prefix = `${this.path}/`;
    const docs = [];
    for (const [key, data] of this.db.store) {
      if (!key.startsWith(prefix)) continue;
      const id = key.slice(prefix.length);
      if (id.includes("/")) continue; // a sub-collection's doc
      if (this.filters.every((f) => matches(data, f))) docs.push(snapOf(this.db, this.path, id));
    }
    const list = this.max === null ? docs : docs.slice(0, this.max);
    return { empty: list.length === 0, size: list.length, docs: list, forEach: (fn) => list.forEach(fn) };
  }
  count() { return { get: async () => { const n = (await this.get()).size; return { data: () => ({ count: n }) }; } }; }
}

class Collection extends Query {
  constructor(db, path) {
    super(db, path);
    this.id = path.split("/").pop();
  }
  doc(id) {
    return new DocRef(this.db, this.path, id === undefined ? `auto-${String(++this.db.autoId).padStart(4, "0")}` : String(id));
  }
  async add(data) {
    const ref = this.doc();
    await ref.set(data);
    return ref;
  }
}

class DocRef {
  constructor(db, path, id) {
    this.db = db;
    this.parentPath = path;
    this.id = id;
    this.path = `${path}/${id}`;
  }
  collection(name) { return new Collection(this.db, `${this.path}/${name}`); }
  async get() { return snapOf(this.db, this.parentPath, this.id); }
  async set(data, opts = {}) {
    const prev = this.db.store.get(this.path);
    const next = opts?.merge && prev ? deepMerge(prev, data) : clone(data);
    this.db.store.set(this.path, next);
    this.db.writes.push({ op: opts?.merge ? "set-merge" : "set", path: this.path, data: clone(data) });
  }
  async update(patch) {
    const prev = this.db.store.get(this.path);
    if (prev === undefined) throw new Error(`fake-db: update of missing doc ${this.path}`);
    const next = clone(prev);
    for (const [k, v] of Object.entries(patch || {})) {
      const parts = k.split(".");
      let o = next;
      for (const p of parts.slice(0, -1)) o = (o[p] && typeof o[p] === "object") ? o[p] : (o[p] = {});
      o[parts.at(-1)] = clone(v);
    }
    this.db.store.set(this.path, next);
    this.db.writes.push({ op: "update", path: this.path, data: clone(patch) });
  }
  async delete() {
    this.db.store.delete(this.path);
    this.db.writes.push({ op: "delete", path: this.path });
  }
}

function deepMerge(a, b) {
  const out = clone(a);
  for (const [k, v] of Object.entries(b || {})) {
    if (v && typeof v === "object" && !Array.isArray(v) && !(v instanceof Date) && out[k] && typeof out[k] === "object" && !Array.isArray(out[k])) out[k] = deepMerge(out[k], v);
    else out[k] = clone(v);
  }
  return out;
}

export class FakeDb {
  constructor() {
    this.store = new Map();
    this.writes = [];
    this.autoId = 0;
  }
  collection(name) { return new Collection(this, name); }
  doc(path) {
    const parts = String(path).split("/");
    return new DocRef(this, parts.slice(0, -1).join("/"), parts.at(-1));
  }
  batch() {
    const ops = [];
    return {
      set: (ref, data, opts) => ops.push(() => ref.set(data, opts)),
      update: (ref, data) => ops.push(() => ref.update(data)),
      delete: (ref) => ops.push(() => ref.delete()),
      commit: async () => { for (const op of ops) await op(); },
    };
  }
  async runTransaction(fn) {
    const tx = {
      get: (ref) => ref.get(),
      set: (ref, data, opts) => ref.set(data, opts),
      update: (ref, data) => ref.update(data),
      delete: (ref) => ref.delete(),
    };
    return fn(tx);
  }
  /** Seed fixture docs: { "collection/doc": data, ... }. */
  seed(docs) {
    for (const [path, data] of Object.entries(docs)) this.store.set(path, clone(data));
  }
  /** Writes logged since `mark` (a number from writes.length). */
  writesSince(mark) {
    return this.writes.slice(mark);
  }
}
