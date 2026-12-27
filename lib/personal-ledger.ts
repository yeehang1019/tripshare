// Personal ledger ("Me"): domain rules and owner-scoped data access.
// Amounts are integer minor units. Nothing here reads or writes shared space ledgers.

export const CURRENCIES = ['MYR', 'SGD', 'USD', 'CNY', 'EUR', 'GBP', 'JPY', 'KRW', 'THB', 'IDR', 'HKD', 'TWD', 'AUD'] as const;
export const EXPENSE_CATEGORIES = ['餐饮', '购物', '交通', '居住', '账单', '娱乐', '健康', '其他'] as const;
export const INCOME_CATEGORIES = ['工资', '奖金', '兼职', '卖东西', '其他'] as const;
export const FREQUENCIES = ['weekly', 'fortnightly', 'semimonthly', 'monthly', 'yearly'] as const;
export const KINDS = ['expense', 'income', 'refund'] as const;
export const MAX_ACTIVE_RULES = 100;
export const TRANSACTION_LIMIT = 10000;
const MAX_AMOUNT = 100_000_000_000;

export type Kind = (typeof KINDS)[number];
export type TransactionRow = { id: string; owner: string; title: string; amount: number; currency: string; kind: string; category: string; date: string; note: string; rule_id: string | null; occurrence: string | null; deleted: number; created_at: string };
export type RuleRow = { id: string; owner: string; title: string; amount: number; currency: string; kind: string; category: string; start: string; frequency: string; month_days: string; revision: number; mode: string; status: string; processed_through: string; created_at: string };
export type OccurrenceRow = { id: string; owner: string; rule_id: string; due: string; status: string; title: string; amount: number; currency: string; kind: string; category: string };
export type BudgetRow = { owner: string; month: string; currency: string; category: string; amount: number };

/** Error with a stable code. The UI translates the code; `message` is an English fallback. */
export class PersonalError extends Error {
  code: string;
  status: number;
  constructor(code: string, status = 400, message = code) { super(message); this.code = code; this.status = status; }
}

export const decimals = (currency: string) => (currency === 'JPY' || currency === 'KRW' ? 0 : 2);

/** Parse a user-typed amount ("12.5") into minor units. Decimal commas are rejected, never guessed. */
export function toMinor(value: unknown, currency: string): number {
  const text = typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : '';
  const places = decimals(currency);
  if (!(places ? /^\d{1,10}(\.\d{1,2})?$/ : /^\d{1,10}$/).test(text)) throw new PersonalError(places ? 'amount_invalid' : 'amount_whole_only');
  const [whole, fraction = ''] = text.split('.');
  const amount = Number(whole) * 10 ** places + Number(fraction.padEnd(places, '0'));
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > MAX_AMOUNT) throw new PersonalError('amount_range');
  return amount;
}

export function fromMinor(amount: number, currency: string): string {
  const places = decimals(currency);
  return (amount / 10 ** places).toFixed(places);
}

export function formatMoney(amount: number, currency: string, locale = 'en'): string {
  const places = decimals(currency);
  const number = new Intl.NumberFormat(locale, { minimumFractionDigits: places, maximumFractionDigits: places }).format(Math.abs(amount) / 10 ** places);
  return `${amount < 0 ? '−' : ''}${currency === 'MYR' ? 'RM ' : currency + ' '}${number}`;
}

/** Calendar date in a time zone as YYYY-MM-DD. Defaults to Malaysia, the user's business day. */
export const today = (at = new Date(), timeZone = 'Asia/Kuala_Lumpur') =>
  new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);

export function validDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < '2000-01-01' || value > '2100-12-31') return false;
  const time = new Date(value + 'T00:00:00Z').getTime();
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}

const iso = (date: Date) => date.toISOString().slice(0, 10);
const lastDay = (year: number, month: number) => new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

/** Every due date from `start` up to and including `until`. Month-end days clamp (31st → 28th/30th). */
export function dueDates(start: string, frequency: string, until: string, monthDays = ''): string[] {
  const [y, m, d] = start.split('-').map(Number);
  const result: string[] = [];
  if (frequency === 'semimonthly') {
    const days = monthDays.split(',').map(Number).sort((a, b) => a - b);
    if (days.length !== 2 || days.some((day) => !Number.isInteger(day) || day < 1 || day > 31) || days[0] === days[1]) throw new PersonalError('semimonthly_days');
    for (let n = 0; n < 1300; n++) {
      const month = m - 1 + n;
      if (iso(new Date(Date.UTC(y, month, 1))) > until) break;
      const last = lastDay(y, month);
      for (const day of new Set(days.map((x) => Math.min(x, last)))) {
        const value = iso(new Date(Date.UTC(y, month, day)));
        if (value >= start && value <= until) result.push(value);
      }
    }
    return result;
  }
  if (!['weekly', 'fortnightly', 'monthly', 'yearly'].includes(frequency)) throw new PersonalError('frequency_invalid');
  for (let n = 0; n < 40000; n++) {
    let date: Date;
    if (frequency === 'weekly' || frequency === 'fortnightly') date = new Date(Date.UTC(y, m - 1, d + n * (frequency === 'weekly' ? 7 : 14)));
    else { const month = m - 1 + n * (frequency === 'yearly' ? 12 : 1); date = new Date(Date.UTC(y, month, Math.min(d, lastDay(y, month)))); }
    const value = iso(date);
    if (value > until) break;
    result.push(value);
  }
  return result;
}

/** The first due date after today; anything due today or earlier is already listed for confirmation. */
export function nextDue(rule: Pick<RuleRow, 'start' | 'frequency' | 'month_days'>, today: string): string {
  if (rule.start > today) return dueDates(rule.start, rule.frequency, iso(new Date(Date.parse(rule.start + 'T00:00:00Z') + 40 * 86400000)), rule.month_days)[0] || rule.start;
  return dueDates(rule.start, rule.frequency, iso(new Date(Date.parse(today + 'T00:00:00Z') + 400 * 86400000)), rule.month_days).find((d) => d > today) || '';
}

/** What this recurring item actually cost last time, used to prefill a variable amount. */
export function lastPaid(rows: TransactionRow[], occurrence: Pick<OccurrenceRow, 'rule_id' | 'currency'>): number {
  let best: TransactionRow | undefined;
  for (const row of rows) if (!row.deleted && row.rule_id === occurrence.rule_id && row.currency === occurrence.currency && (!best || row.date > best.date)) best = row;
  return best?.amount || 0;
}

export const categoryFits = (category: string, kind: string) =>
  kind === 'income' ? (INCOME_CATEGORIES as readonly string[]).includes(category) : (EXPENSE_CATEGORIES as readonly string[]).includes(category);

/** Content fingerprint used for optimistic edits across devices. */
export const transactionVersion = (t: Pick<TransactionRow, 'title' | 'amount' | 'currency' | 'kind' | 'category' | 'date' | 'note' | 'deleted'>) =>
  JSON.stringify([t.title, t.amount, t.currency, t.kind, t.category, t.date, t.note || '', t.deleted || 0]);

// ---------- summaries (pure) ----------
export type SummaryRow = { kind: string; amount: number; currency: string; category: string; date: string; rule_id?: string | null };
export const sourceNames = { manual: 'manual', recurring: 'recurring', shared: 'shared' } as const;

/** Spending for one month and currency. Refunds reduce spending; income is excluded. */
export function monthSummary(rows: SummaryRow[], month: string, currency: string, limit = 5) {
  const sources = { manual: 0, recurring: 0, shared: 0 };
  const byCategory = new Map<string, number>();
  let spent = 0, income = 0;
  for (const row of rows) {
    if (row.currency !== currency || !row.date.startsWith(month)) continue;
    if (row.kind === 'income') { income += row.amount; continue; }
    const amount = row.kind === 'refund' ? -row.amount : row.amount;
    spent += amount;
    sources[(row as { shared?: boolean }).shared ? 'shared' : row.rule_id ? 'recurring' : 'manual'] += amount;
    byCategory.set(row.category || '其他', (byCategory.get(row.category || '其他') || 0) + amount);
  }
  const all = [...byCategory].map(([category, value]) => ({ category, value })).sort((a, b) => b.value - a.value);
  let categories = all;
  if (all.length > limit) {
    const head = all.filter((x) => x.category !== '其他').slice(0, limit - 1);
    const names = new Set(head.map((x) => x.category));
    categories = [...head, { category: '其他', value: all.filter((x) => !names.has(x.category)).reduce((n, x) => n + x.value, 0) }];
  }
  return { month, currency, spent, income, sources, categories };
}

/** Same calendar days of the previous month, so a partial month compares fairly. */
export function previousMonth(month: string) {
  const [y, m] = month.split('-').map(Number);
  return iso(new Date(Date.UTC(y, m - 2, 1))).slice(0, 7);
}

export function budgetStatus(spent: number, budget: number) {
  return { budget, spent, remaining: budget - spent, ratio: budget > 0 ? spent / budget : 0, over: spent > budget };
}

// ---------- salary plan ----------
/** Stored next to the category budgets: the month's salary, and set-asides named by the owner. */
export const SALARY = 'salary';
export const PLAN_PREFIX = 'plan:';
export const isPlanName = (name: string) => name.trim() === name && name.length > 0 && name.length <= 30;
const budgetCategory = (value: unknown) => typeof value === 'string' && (value === 'all' || value === SALARY || (EXPENSE_CATEGORIES as readonly string[]).includes(value) || (value.startsWith(PLAN_PREFIX) && isPlanName(value.slice(PLAN_PREFIX.length))));

/** How one month's salary is shared out. `spent` is null for set-asides, which have no matching records. */
export function salaryPlan(budgets: Pick<BudgetRow, 'month' | 'currency' | 'category' | 'amount'>[], rows: SummaryRow[], month: string, currency: string) {
  const mine = budgets.filter((b) => b.month === month && b.currency === currency);
  const summary = monthSummary(rows, month, currency, Number.MAX_SAFE_INTEGER);
  const spentOf = (c: string) => summary.categories.find((x) => x.category === c)?.value || 0;
  const amountOf = (c: string) => mine.find((b) => b.category === c)?.amount || 0;
  const salary = amountOf(SALARY);
  const spending = EXPENSE_CATEGORIES.map((category) => ({ category: category as string, amount: amountOf(category), spent: spentOf(category) as number | null }));
  const setAside = mine.filter((b) => b.category.startsWith(PLAN_PREFIX)).sort((a, b) => b.amount - a.amount || a.category.localeCompare(b.category))
    .map((b) => ({ category: b.category, amount: b.amount, spent: null as number | null }));
  const assigned = [...spending, ...setAside].reduce((n, x) => n + x.amount, 0);
  const saved = setAside.reduce((n, x) => n + x.amount, 0);
  // `left` is what the plan has not assigned; `balance` is what remains after set-asides and real spending.
  return { salary, income: summary.income, spending, setAside, assigned, left: salary - assigned, spent: summary.spent, balance: salary - saved - summary.spent };
}

/** "20%" means 20 percent of the salary; anything else is read as an amount. Returns the text to save. */
export function planAmount(text: string, salary: number, currency: string): string {
  const value = text.trim(), percent = /^(\d{1,3}(?:\.\d{1,2})?)\s*%$/.exec(value);
  if (!percent) return value;
  const share = Math.round((salary * Number(percent[1])) / 100);
  if (!salary || Number(percent[1]) > 100 || share <= 0) throw new PersonalError('amount_range');
  return fromMinor(share, currency);
}

// ---------- CSV ----------
const csvCell = (value: string | number) => {
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = "'" + text; // neutralise spreadsheet formulas
  return /[",\n\r]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
};
export function transactionsCsv(rows: Pick<TransactionRow, 'date' | 'kind' | 'title' | 'category' | 'amount' | 'currency' | 'note'>[]) {
  const header = ['date', 'type', 'title', 'category', 'amount', 'currency', 'note'];
  const lines = rows.map((t) => [t.date, t.kind, t.title, t.category, fromMinor(t.amount, t.currency), t.currency, t.note || ''].map(csvCell).join(','));
  return '\ufeff' + [header.join(','), ...lines].join('\r\n') + '\r\n';
}

// ---------- data access ----------
type Statement = { bind(...values: unknown[]): Statement; first<T = unknown>(): Promise<T | null>; all<T = unknown>(): Promise<{ results: T[] }>; run(): Promise<{ meta: { changes?: number } }> };
export type Db = { prepare(sql: string): Statement; batch(statements: Statement[]): Promise<{ meta: { changes?: number } }[]> };

const clean = (input: unknown) => {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new PersonalError('request_invalid');
  return input as Record<string, any>;
};
const idOf = (value: unknown) => {
  const id = String(value ?? '');
  if (!/^[\w:-]{8,100}$/.test(id)) throw new PersonalError('id_invalid');
  return id;
};

function checkEntry(b: Record<string, any>) {
  if (typeof b.title !== 'string' || !b.title.trim() || b.title.length > 100) throw new PersonalError('title_invalid');
  if (!(CURRENCIES as readonly string[]).includes(b.currency)) throw new PersonalError('currency_invalid');
  if (!(KINDS as readonly string[]).includes(b.kind)) throw new PersonalError('kind_invalid');
  if (!categoryFits(b.category, b.kind)) throw new PersonalError('category_invalid');
  if (!validDate(b.date)) throw new PersonalError('date_invalid');
}

export async function loadAll(db: Db, owner: string, now = today()) {
  await reconcile(db, owner, now);
  const [tx, rules, budgets, occ] = await Promise.all([
    db.prepare('SELECT * FROM me_transactions WHERE owner=? AND deleted=0 ORDER BY date DESC, created_at DESC, id DESC LIMIT ?').bind(owner, TRANSACTION_LIMIT + 1).all<TransactionRow>(),
    db.prepare('SELECT * FROM me_rules WHERE owner=? ORDER BY created_at DESC').bind(owner).all<RuleRow>(),
    db.prepare('SELECT * FROM me_budgets WHERE owner=?').bind(owner).all<BudgetRow>(),
    db.prepare("SELECT * FROM me_occurrences WHERE owner=? AND (status='due' OR due>=?) ORDER BY due DESC, id DESC LIMIT 600").bind(owner, previousMonth(now.slice(0, 7)) + '-01').all<OccurrenceRow>(),
  ]);
  const truncated = tx.results.length > TRANSACTION_LIMIT;
  const transactions = truncated ? tx.results.slice(0, TRANSACTION_LIMIT) : tx.results;
  return { today: now, transactions, truncated, rules: rules.results, budgets: budgets.results, occurrences: occ.results, due: occ.results.filter((o) => o.status === 'due').sort((a, b) => a.due.localeCompare(b.due)) };
}

/** Materialise due dates of active rules. Idempotent: occurrences are keyed by rule and date. */
export async function reconcile(db: Db, owner: string, now: string, ruleId?: string) {
  const rules = await db.prepare("SELECT * FROM me_rules WHERE owner=? AND status='active'").bind(owner).all<RuleRow>();
  for (const r of rules.results) {
    if ((ruleId && r.id !== ruleId) || r.processed_through >= now) continue;
    const statements = dueDates(r.start, r.frequency, now, r.month_days)
      .filter((d) => d > r.processed_through)
      .map((date) => db.prepare("INSERT OR IGNORE INTO me_occurrences (id,owner,rule_id,due,status,title,amount,currency,kind,category) SELECT ?,?,?,?,'due',?,?,?,?,? WHERE EXISTS (SELECT 1 FROM me_rules WHERE id=? AND owner=? AND revision=? AND status='active')")
        .bind(r.id + ':' + date, owner, r.id, date, r.title, r.amount, r.currency, r.kind, r.category, r.id, owner, r.revision));
    for (let i = 0; i < statements.length; i += 80) await db.batch(statements.slice(i, i + 80));
    await db.prepare("UPDATE me_rules SET processed_through=MAX(processed_through,?) WHERE id=? AND owner=? AND revision=? AND status='active'").bind(now, r.id, owner, r.revision).run();
  }
}

export async function perform(db: Db, owner: string, input: unknown, now = today()): Promise<Record<string, unknown>> {
  const b = clean(input);
  switch (b.action) {
    case 'add': return add(db, owner, b, now);
    case 'edit': return edit(db, owner, b, now);
    case 'delete': return remove(db, owner, b);
    case 'rule': return createRule(db, owner, b, now);
    case 'rule_edit': return editRule(db, owner, b, now);
    case 'rule_status': return ruleStatus(db, owner, b, now);
    case 'settle': return settle(db, owner, b, now);
    case 'skip': return skip(db, owner, b);
    case 'restore': return restore(db, owner, b);
    case 'budget': return budget(db, owner, b);
    case 'plan_copy': return copyPlan(db, owner, b);
    default: throw new PersonalError('action_invalid');
  }
}

async function add(db: Db, owner: string, b: Record<string, any>, now: string) {
  checkEntry(b);
  if (b.date > now) throw new PersonalError('date_future');
  const note = String(b.note ?? '');
  if (note.length > 500) throw new PersonalError('note_long');
  const id = idOf(b.id), amount = toMinor(b.amount, b.currency);
  await db.prepare('INSERT OR IGNORE INTO me_transactions (id,owner,title,amount,currency,kind,category,date,note,deleted,created_at) VALUES (?,?,?,?,?,?,?,?,?,0,?)')
    .bind(id, owner, b.title.trim(), amount, b.currency, b.kind, b.category, b.date, note, new Date().toISOString()).run();
  const saved = await db.prepare('SELECT * FROM me_transactions WHERE id=? AND owner=?').bind(id, owner).first<TransactionRow>();
  const same = saved && !saved.rule_id && transactionVersion(saved) === transactionVersion({ title: b.title.trim(), amount, currency: b.currency, kind: b.kind, category: b.category, date: b.date, note, deleted: 0 });
  if (!same) throw new PersonalError('id_conflict', 409);
  return { ok: true, id };
}

async function edit(db: Db, owner: string, b: Record<string, any>, now: string) {
  checkEntry(b);
  const id = idOf(b.id), note = String(b.note ?? '');
  if (note.length > 500) throw new PersonalError('note_long');
  const existing = await db.prepare('SELECT * FROM me_transactions WHERE id=? AND owner=? AND deleted=0').bind(id, owner).first<TransactionRow>();
  if (!existing) throw new PersonalError('not_found', 404);
  if (b.date > now && b.date !== existing.date) throw new PersonalError('date_future');
  if (b.edit_version !== transactionVersion(existing)) throw new PersonalError('stale', 409);
  const amount = toMinor(b.amount, b.currency);
  const changed = await db.prepare('UPDATE me_transactions SET title=?,amount=?,currency=?,kind=?,category=?,date=?,note=? WHERE id=? AND owner=? AND deleted=0 AND title=? AND amount=? AND currency=? AND kind=? AND category=? AND date=? AND note=?')
    .bind(b.title.trim(), amount, b.currency, b.kind, b.category, b.date, note, id, owner, existing.title, existing.amount, existing.currency, existing.kind, existing.category, existing.date, existing.note || '').run();
  if (!changed.meta.changes) throw new PersonalError('stale', 409);
  return { ok: true };
}

async function remove(db: Db, owner: string, b: Record<string, any>) {
  const id = idOf(b.id);
  const tx = await db.prepare('SELECT * FROM me_transactions WHERE id=? AND owner=?').bind(id, owner).first<TransactionRow>();
  if (!tx) throw new PersonalError('not_found', 404);
  if (tx.deleted) return { ok: true };
  if (b.edit_version !== transactionVersion(tx)) throw new PersonalError('stale', 409);
  const statements = [];
  // Deleting the transaction of a recurring item reopens that period instead of losing it.
  if (tx.rule_id) statements.push(db.prepare("UPDATE me_occurrences SET status='due' WHERE owner=? AND rule_id=? AND due=? AND status='recorded'").bind(owner, tx.rule_id, tx.occurrence));
  statements.push(db.prepare('UPDATE me_transactions SET deleted=1 WHERE id=? AND owner=? AND deleted=0 AND title=? AND amount=? AND date=?').bind(id, owner, tx.title, tx.amount, tx.date));
  const result = await db.batch(statements);
  if (!result[result.length - 1].meta.changes) throw new PersonalError('stale', 409);
  return { ok: true };
}

function ruleFields(b: Record<string, any>) {
  checkEntry(b);
  if (!(FREQUENCIES as readonly string[]).includes(b.frequency) || !['fixed', 'variable'].includes(b.mode) || b.kind === 'refund') throw new PersonalError('rule_invalid');
  let monthDays = '';
  if (b.frequency === 'semimonthly') {
    if (typeof b.month_days !== 'string' || !/^\d{1,2},\d{1,2}$/.test(b.month_days)) throw new PersonalError('semimonthly_days');
    const days = b.month_days.split(',').map(Number).sort((x: number, y: number) => x - y);
    if (days.some((d: number) => d < 1 || d > 31) || days[0] === days[1]) throw new PersonalError('semimonthly_days');
    monthDays = days.join(',');
  }
  const amount = b.mode === 'variable' ? 0 : toMinor(b.amount, b.currency);
  return { amount, monthDays, title: b.title.trim() as string };
}

async function createRule(db: Db, owner: string, b: Record<string, any>, now: string) {
  const id = idOf(b.id), f = ruleFields(b);
  const count = await db.prepare("SELECT COUNT(*) AS n FROM me_rules WHERE owner=? AND status!='ended'").bind(owner).first<{ n: number }>();
  if (count && count.n >= MAX_ACTIVE_RULES) throw new PersonalError('rule_limit');
  await db.prepare("INSERT OR IGNORE INTO me_rules (id,owner,title,amount,currency,kind,category,start,frequency,month_days,mode,status,processed_through,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,'active','',?)")
    .bind(id, owner, f.title, f.amount, b.currency, b.kind, b.category, b.date, b.frequency, f.monthDays, b.mode, new Date().toISOString()).run();
  const saved = await db.prepare('SELECT * FROM me_rules WHERE id=? AND owner=?').bind(id, owner).first<RuleRow>();
  const want = [f.title, f.amount, b.currency, b.kind, b.category, b.date, b.frequency, f.monthDays, b.mode];
  if (!saved || JSON.stringify([saved.title, saved.amount, saved.currency, saved.kind, saved.category, saved.start, saved.frequency, saved.month_days, saved.mode]) !== JSON.stringify(want)) throw new PersonalError('id_conflict', 409);
  await reconcile(db, owner, now, id);
  return { ok: true, id };
}

async function editRule(db: Db, owner: string, b: Record<string, any>, now: string) {
  const id = idOf(b.id), f = ruleFields(b);
  const existing = await db.prepare('SELECT * FROM me_rules WHERE id=? AND owner=?').bind(id, owner).first<RuleRow>();
  if (!existing) throw new PersonalError('not_found', 404);
  if (existing.status === 'ended') throw new PersonalError('rule_ended', 409);
  if (!Number.isSafeInteger(b.revision) || b.revision !== existing.revision) throw new PersonalError('stale', 409);
  await reconcile(db, owner, now, id); // finish overdue dates under the old terms first
  const updated = await db.prepare("UPDATE me_rules SET title=?,amount=?,currency=?,kind=?,category=?,start=?,frequency=?,month_days=?,mode=?,processed_through=MAX(processed_through,?),revision=revision+1 WHERE id=? AND owner=? AND revision=? AND status!='ended'")
    .bind(f.title, f.amount, b.currency, b.kind, b.category, b.date, b.frequency, f.monthDays, b.mode, now, id, owner, b.revision).run();
  if (!updated.meta.changes) throw new PersonalError('stale', 409);
  return { ok: true };
}

async function ruleStatus(db: Db, owner: string, b: Record<string, any>, now: string) {
  if (!['active', 'paused', 'ended'].includes(b.status)) throw new PersonalError('status_invalid');
  await reconcile(db, owner, now);
  // Resuming starts today: periods that passed while paused are deliberately not backfilled.
  const changed = await db.prepare("UPDATE me_rules SET status=?,processed_through=?,revision=revision+1 WHERE id=? AND owner=? AND revision=? AND status!='ended'")
    .bind(b.status, now, idOf(b.id), owner, b.revision ?? -1).run();
  if (!changed.meta.changes) throw new PersonalError('stale', 409);
  return { ok: true };
}

/** Confirm that a due recurring item really happened: creates the transaction and closes the period. */
async function settle(db: Db, owner: string, b: Record<string, any>, now: string) {
  const id = idOf(b.id);
  const o = await db.prepare("SELECT * FROM me_occurrences WHERE id=? AND owner=? AND status='due'").bind(id, owner).first<OccurrenceRow>();
  if (!o) throw new PersonalError('already_handled', 409);
  if (!validDate(b.date) || b.date > now) throw new PersonalError('date_future');
  const amount = b.amount !== undefined && b.amount !== '' ? toMinor(b.amount, o.currency) : o.amount;
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new PersonalError('amount_required');
  await db.batch([
    db.prepare("INSERT OR IGNORE INTO me_transactions (id,owner,title,amount,currency,kind,category,date,note,rule_id,occurrence,deleted,created_at) SELECT id,owner,title,?,currency,kind,category,?,'',rule_id,due,0,? FROM me_occurrences WHERE id=? AND owner=? AND status='due'")
      .bind(amount, b.date, new Date().toISOString(), o.id, owner),
    db.prepare("UPDATE me_occurrences SET status='recorded',amount=? WHERE id=? AND owner=? AND status='due' AND EXISTS (SELECT 1 FROM me_transactions WHERE id=? AND owner=? AND deleted=0)").bind(amount, o.id, owner, o.id, owner),
  ]);
  const done = await db.prepare("SELECT status FROM me_occurrences WHERE id=? AND owner=?").bind(o.id, owner).first<{ status: string }>();
  if (done?.status !== 'recorded') throw new PersonalError('already_handled', 409);
  return { ok: true, id: o.id };
}

async function skip(db: Db, owner: string, b: Record<string, any>) {
  const result = await db.prepare("UPDATE me_occurrences SET status='skipped' WHERE id=? AND owner=? AND status='due'").bind(String(b.id), owner).run();
  if (!result.meta.changes) throw new PersonalError('already_handled', 409);
  return { ok: true };
}

async function restore(db: Db, owner: string, b: Record<string, any>) {
  const result = await db.prepare("UPDATE me_occurrences SET status='due' WHERE id=? AND owner=? AND status='skipped'").bind(String(b.id), owner).run();
  if (!result.meta.changes) throw new PersonalError('already_handled', 409);
  return { ok: true };
}

async function budget(db: Db, owner: string, b: Record<string, any>) {
  if (typeof b.month !== 'string' || !/^20\d\d-(0[1-9]|1[0-2])$/.test(b.month) || !(CURRENCIES as readonly string[]).includes(b.currency)) throw new PersonalError('budget_invalid');
  if (!budgetCategory(b.category)) throw new PersonalError('budget_invalid');
  if (b.amount === '' || b.amount === null) {
    await db.prepare('DELETE FROM me_budgets WHERE owner=? AND month=? AND currency=? AND category=?').bind(owner, b.month, b.currency, b.category).run();
    return { ok: true };
  }
  await db.prepare('INSERT INTO me_budgets (owner,month,currency,category,amount) VALUES (?,?,?,?,?) ON CONFLICT(owner,month,currency,category) DO UPDATE SET amount=excluded.amount')
    .bind(owner, b.month, b.currency, b.category, toMinor(b.amount, b.currency)).run();
  return { ok: true };
}

/** Start a month from the previous one. Lines already filled in for this month are kept. */
async function copyPlan(db: Db, owner: string, b: Record<string, any>) {
  if (typeof b.month !== 'string' || !/^20\d\d-(0[1-9]|1[0-2])$/.test(b.month) || !(CURRENCIES as readonly string[]).includes(b.currency)) throw new PersonalError('budget_invalid');
  await db.prepare("INSERT OR IGNORE INTO me_budgets (owner,month,currency,category,amount) SELECT owner,?,currency,category,amount FROM me_budgets WHERE owner=? AND month=? AND currency=? AND category!='all'")
    .bind(b.month, owner, previousMonth(b.month), b.currency).run();
  return { ok: true };
}

/** Spending so far this month against the same calendar days of last month. */
export function spentSameDays(rows: SummaryRow[], now: string, currency: string) {
  const month = now.slice(0, 7), day = now.slice(8, 10), previous = previousMonth(month);
  const upTo = (m: string, limit: string) => monthSummary(rows.filter((r) => r.date.slice(8, 10) <= limit || !r.date.startsWith(m)), m, currency).spent;
  return { current: upTo(month, day), previous: upTo(previous, day) };
}

/** The currency the user spent most in this month; falls back to MYR. */
export function primaryCurrency(rows: SummaryRow[], month: string): string {
  const spent = new Map<string, number>();
  for (const r of rows) if (r.kind !== 'income' && r.date.startsWith(month)) spent.set(r.currency, (spent.get(r.currency) || 0) + (r.kind === 'refund' ? -r.amount : r.amount));
  return [...spent].sort((a, b) => b[1] - a[1])[0]?.[0] || 'MYR';
}
