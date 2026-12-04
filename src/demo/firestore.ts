/**
 * Reemplazo en memoria de `firebase/firestore` para la demo (se enlaza con un alias de Vite).
 * Implementa solo el subconjunto de la API que usa la app. No hay red ni persistencia:
 * los datos viven en este módulo y vuelven al estado inicial al recargar la página.
 */

export class Timestamp {
    readonly seconds: number;
    readonly nanoseconds: number;
    constructor(seconds: number, nanoseconds = 0) { this.seconds = seconds; this.nanoseconds = nanoseconds; }
    static now() { return Timestamp.fromMillis(Date.now()); }
    static fromDate(d: Date) { return Timestamp.fromMillis(d.getTime()); }
    static fromMillis(ms: number) { return new Timestamp(Math.floor(ms / 1000), (ms % 1000) * 1e6); }
    toDate() { return new Date(this.toMillis()); }
    toMillis() { return this.seconds * 1000 + Math.floor(this.nanoseconds / 1e6); }
}

class FieldValue {
    readonly kind: 'increment' | 'serverTimestamp' | 'delete';
    readonly n: number;
    constructor(kind: 'increment' | 'serverTimestamp' | 'delete', n = 0) { this.kind = kind; this.n = n; }
}
export const increment = (n: number) => new FieldValue('increment', n);
export const serverTimestamp = () => new FieldValue('serverTimestamp');
export const deleteField = () => new FieldValue('delete');

export interface Firestore { readonly __demo: true }
export const getFirestore = (): Firestore => ({ __demo: true });

export interface CollectionReference { type: 'collection'; path: string }
export interface DocumentReference { type: 'document'; path: string; id: string; parent: string }
type Constraint =
    | { t: 'where'; field: string; op: string; value: unknown }
    | { t: 'orderBy'; field: string; dir: 'asc' | 'desc' }
    | { t: 'limit'; n: number };
export interface Query { type: 'query'; path: string; constraints: Constraint[] }
type Source = CollectionReference | Query;

export const collection = (_db: Firestore, ...seg: string[]): CollectionReference => ({ type: 'collection', path: seg.join('/') });
export const doc = (_db: Firestore, ...seg: string[]): DocumentReference =>
    ({ type: 'document', path: seg.join('/'), id: seg[seg.length - 1], parent: seg.slice(0, -1).join('/') });
export const where = (field: string, op: string, value: unknown): Constraint => ({ t: 'where', field, op, value });
export const orderBy = (field: string, dir: 'asc' | 'desc' = 'asc'): Constraint => ({ t: 'orderBy', field, dir });
export const limit = (n: number): Constraint => ({ t: 'limit', n });
export const query = (src: Source, ...constraints: Constraint[]): Query =>
    src.type === 'query' ? { ...src, constraints: [...src.constraints, ...constraints] } : { type: 'query', path: src.path, constraints };

// ───────── Motor ─────────
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type DocumentData = Record<string, any>;
type Data = DocumentData;
const tables = new Map<string, Map<string, Data>>();
const listeners = new Set<{ path: string; fire: () => void }>();
let seq = 0;
const newId = () => `${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const table = (p: string) => { let t = tables.get(p); if (!t) tables.set(p, (t = new Map())); return t; };
const notify = (paths: Iterable<string>) => { const s = new Set(paths); listeners.forEach((l) => s.has(l.path) && l.fire()); };

function resolve(prev: Data, patch: Data): Data {
    const out: Data = { ...prev };
    for (const [k, v] of Object.entries(patch)) {
        if (v instanceof FieldValue) {
            if (v.kind === 'delete') delete out[k];
            else out[k] = v.kind === 'increment' ? ((out[k] as number) || 0) + v.n : Timestamp.now();
        } else if (v !== undefined) out[k] = v;
    }
    return out;
}
const cmp = (v: unknown) => (v instanceof Timestamp ? v.toMillis() : v) as never;
function passes(row: Data, c: Extract<Constraint, { t: 'where' }>) {
    const a = cmp(row[c.field]), b = cmp(c.value);
    switch (c.op) {
        case '==': return a === b;
        case '!=': return a !== b;
        case '>': return a > b;
        case '>=': return a >= b;
        case '<': return a < b;
        case '<=': return a <= b;
        case 'in': return (c.value as unknown[]).map(cmp).includes(a);
        default: return true;
    }
}
const copy = (v: unknown): unknown =>
    v instanceof Timestamp ? v : Array.isArray(v) ? v.map(copy)
        : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, copy(x)])) : v;

// ───────── Snapshots ─────────
export class QueryDocumentSnapshot {
    readonly id: string;
    private readonly raw: Data;
    constructor(id: string, raw: Data) { this.id = id; this.raw = raw; }
    data() { return copy(this.raw) as Data; }
    exists() { return true; }
}
export class DocumentSnapshot {
    readonly id: string;
    private readonly raw: Data | undefined;
    constructor(id: string, raw: Data | undefined) { this.id = id; this.raw = raw; }
    data(): Data | undefined { return this.raw ? (copy(this.raw) as Data) : undefined; }
    // Como en Firestore: tras `exists()` el compilador sabe que `data()` devuelve datos.
    exists(): this is ExistingDocumentSnapshot { return this.raw !== undefined; }
}
export interface ExistingDocumentSnapshot extends DocumentSnapshot { data(): Data }

export class QuerySnapshot {
    readonly docs: QueryDocumentSnapshot[];
    constructor(docs: QueryDocumentSnapshot[]) { this.docs = docs; }
    get size() { return this.docs.length; }
    get empty() { return this.docs.length === 0; }
    forEach(fn: (d: QueryDocumentSnapshot) => void) { this.docs.forEach(fn); }
}

function run(src: Source): QuerySnapshot {
    const cons = src.type === 'query' ? src.constraints : [];
    let rows = [...table(src.path).entries()].map(([id, d]) => ({ id, d }));
    cons.forEach((c) => { if (c.t === 'where') rows = rows.filter((r) => passes(r.d, c)); });
    const orders = cons.filter((c): c is Extract<Constraint, { t: 'orderBy' }> => c.t === 'orderBy');
    if (orders.length) {
        rows.sort((x, y) => {
            for (const o of orders) {
                const a = cmp(x.d[o.field]), b = cmp(y.d[o.field]);
                if (a !== b) return (a < b ? -1 : 1) * (o.dir === 'asc' ? 1 : -1);
            }
            return 0;
        });
    }
    const lim = cons.find((c): c is Extract<Constraint, { t: 'limit' }> => c.t === 'limit');
    if (lim) rows = rows.slice(0, lim.n);
    return new QuerySnapshot(rows.map((r) => new QueryDocumentSnapshot(r.id, r.d)));
}

// ───────── Lectura ─────────
export function onSnapshot(src: Source, next: (s: QuerySnapshot) => void, error?: (e: Error) => void): () => void;
export function onSnapshot(src: DocumentReference, next: (s: DocumentSnapshot) => void, error?: (e: Error) => void): () => void;
export function onSnapshot(src: Source | DocumentReference, next: (s: never) => void, error?: (e: Error) => void) {
    let active = true;
    const fire = () => {
        if (!active) return;
        try {
            next((src.type === 'document' ? new DocumentSnapshot(src.id, table(src.parent).get(src.id)) : run(src)) as never);
        } catch (e) { error?.(e as Error); }
    };
    const entry = { path: src.type === 'document' ? src.parent : src.path, fire };
    listeners.add(entry);
    queueMicrotask(fire); // como Firestore, la primera respuesta es asíncrona
    return () => { active = false; listeners.delete(entry); };
}
export const getDocs = async (src: Source) => run(src);
export const getDoc = async (ref: DocumentReference) => new DocumentSnapshot(ref.id, table(ref.parent).get(ref.id));

// ───────── Escritura ─────────
export async function addDoc(col: CollectionReference, data: Data): Promise<DocumentReference> {
    const id = newId();
    table(col.path).set(id, resolve({}, data));
    notify([col.path]);
    return { type: 'document', path: `${col.path}/${id}`, id, parent: col.path };
}
export async function setDoc(ref: DocumentReference, data: Data, opts?: { merge?: boolean }) {
    table(ref.parent).set(ref.id, resolve(opts?.merge ? table(ref.parent).get(ref.id) ?? {} : {}, data));
    notify([ref.parent]);
}
export async function updateDoc(ref: DocumentReference, patch: Data) {
    const cur = table(ref.parent).get(ref.id);
    if (!cur) throw new Error(`No existe el documento ${ref.path}`);
    table(ref.parent).set(ref.id, resolve(cur, patch));
    notify([ref.parent]);
}
export async function deleteDoc(ref: DocumentReference) {
    table(ref.parent).delete(ref.id);
    notify([ref.parent]);
}
/** Lote: aplica todas las operaciones juntas y notifica una vez por colección. */
export function writeBatch(_db: Firestore) {
    const ops: (() => string)[] = [];
    const batch = {
        set(ref: DocumentReference, data: Data) { ops.push(() => { table(ref.parent).set(ref.id, resolve({}, data)); return ref.parent; }); return batch; },
        update(ref: DocumentReference, patch: Data) {
            ops.push(() => {
                const cur = table(ref.parent).get(ref.id);
                if (!cur) throw new Error(`No existe el documento ${ref.path}`);
                table(ref.parent).set(ref.id, resolve(cur, patch));
                return ref.parent;
            });
            return batch;
        },
        delete(ref: DocumentReference) { ops.push(() => { table(ref.parent).delete(ref.id); return ref.parent; }); return batch; },
        async commit() { notify(ops.map((o) => o())); },
    };
    return batch;
}

/** Usado por el seed de la demo para cargar los datos iniciales. */
export function loadCollections(data: Record<string, Record<string, Data>>) {
    for (const [path, rows] of Object.entries(data)) tables.set(path, new Map(Object.entries(rows)));
    notify(Object.keys(data));
}
