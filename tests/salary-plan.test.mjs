import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'vite';

const server = await createServer({ configFile: false, appType: 'custom', logLevel: 'silent', server: { middlewareMode: true, watch: null, hmr: false } });
const { salaryPlan, planAmount, perform, PersonalError } = await server.ssrLoadModule('/lib/personal-ledger.ts');
test.after(() => server.close());

const budget = (category, amount, month = '2026-12') => ({ month, currency: 'MYR', category, amount });

test('salary plan adds up set-asides and category budgets, and keeps every category spend', () => {
  const rows = ['餐饮', '购物', '交通', '居住', '账单', '娱乐'].map((category, i) => ({ kind: 'expense', amount: (i + 1) * 100, currency: 'MYR', category, date: '2026-12-05' }));
  const plan = salaryPlan([budget('salary', 500000), budget('餐饮', 80000), budget('娱乐', 20000), budget('plan:储蓄', 100000), budget('all', 999999), budget('plan:old', 1, '2026-11')], rows, '2026-12', 'MYR');
  assert.equal(plan.salary, 500000);
  assert.equal(plan.assigned, 200000);
  assert.equal(plan.left, 300000);
  assert.equal(plan.spent, 2100);
  assert.equal(plan.balance, 500000 - 100000 - 2100);
  assert.deepEqual(plan.setAside, [{ category: 'plan:储蓄', amount: 100000, spent: null }]);
  assert.deepEqual(plan.spending.filter((x) => x.spent).map((x) => x.spent), [100, 200, 300, 400, 500, 600]);
});

test('recurring items show the next date and remember what was paid last', async () => {
  const { nextDue, lastPaid } = await server.ssrLoadModule('/lib/personal-ledger.ts');
  const rule = { start: '2026-10-17', frequency: 'monthly', month_days: '' };
  assert.equal(nextDue(rule, '2026-12-27'), '2027-01-17');
  assert.equal(nextDue(rule, '2026-12-17'), '2027-01-17');
  assert.equal(nextDue({ ...rule, start: '2027-03-31' }, '2026-12-27'), '2027-03-31');
  assert.equal(nextDue({ start: '2026-01-01', frequency: 'semimonthly', month_days: '1,15' }, '2026-12-27'), '2027-01-01');
  const row = (date, amount, extra = {}) => ({ rule_id: 'r', currency: 'MYR', date, amount, deleted: 0, ...extra });
  const rows = [row('2026-11-17', 12000), row('2026-12-17', 13000), row('2026-12-20', 1, { deleted: 1 }), row('2026-12-21', 2, { rule_id: 'x' }), row('2026-12-22', 3, { currency: 'SGD' })];
  assert.equal(lastPaid(rows, { rule_id: 'r', currency: 'MYR' }), 13000);
  assert.equal(lastPaid([], { rule_id: 'r', currency: 'MYR' }), 0);
});

test('a percentage is a share of the salary', () => {
  assert.equal(planAmount('20%', 500000, 'MYR'), '1000.00');
  assert.equal(planAmount('150.5', 0, 'MYR'), '150.5');
  assert.throws(() => planAmount('20%', 0, 'MYR'), PersonalError);
  assert.throws(() => planAmount('101%', 500000, 'MYR'), PersonalError);
});

test('only known plan lines can be saved, and copying stays inside the owner and keeps this month', async () => {
  const calls = [];
  const db = { prepare: (sql) => ({ bind: (...values) => ({ run: async () => { calls.push({ sql, values }); return { meta: {} }; } }) }) };
  const save = (category) => perform(db, 'me@x', { action: 'budget', month: '2026-12', currency: 'MYR', category, amount: '10' });
  for (const category of ['salary', 'plan:储蓄', '餐饮']) await save(category);
  for (const category of ['plan:', 'plan: x', 'plan:' + 'x'.repeat(31), 'anything']) await assert.rejects(save(category), PersonalError);
  calls.length = 0;
  await perform(db, 'me@x', { action: 'plan_copy', month: '2027-01', currency: 'MYR' });
  assert.match(calls[0].sql, /INSERT OR IGNORE/);
  assert.deepEqual(calls[0].values, ['2027-01', 'me@x', '2026-12', 'MYR']);
});
