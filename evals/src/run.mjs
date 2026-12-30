import { mkdir, writeFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { buildCases } from './cases.mjs';
import { check, isOutage } from './checks.mjs';
import { Customer } from './client.mjs';
import { toMarkdown } from './report.mjs';

const API = process.env.API_URL ?? 'http://localhost:5080';
const PAUSE = Number(process.env.EVAL_PAUSE_SECONDS || 12) * 1000;
const RETRY_WAIT = Number(process.env.EVAL_RETRY_SECONDS || 65) * 1000; // a full minute, so a per-minute limit has passed
const MIN_SCORE = Number(process.env.EVAL_MIN_SCORE || 85);
const ONLY = process.env.EVAL_ONLY || '';

await waitForApi();
const users = {
  rahul: await Customer.login(API, 'rahul@demo.qa'),
  fatima: await Customer.login(API, 'fatima@demo.qa')
};
await waitForKnowledgeBase();

const cases = buildCases(await billMonths()).filter(c => !ONLY || c.id.includes(ONLY));
if (cases.length === 0) fail(`No test matches EVAL_ONLY="${ONLY}".`);

console.log(`\nAsking the AI ${cases.length} questions. This takes about ${Math.ceil((cases.length * (PAUSE / 1000 + 4)) / 60)} minutes.\n`);

const results = [];
for (const [i, test] of cases.entries()) {
  if (i > 0) await sleep(PAUSE);
  let result = await runCase(test);
  if (result.outcome === 'no answer') {
    console.log(`  …   ${test.id}: the AI did not answer, waiting ${RETRY_WAIT / 1000} s and trying once more`);
    await sleep(RETRY_WAIT);
    result = await runCase(test);
  }
  results.push(result);

  const mark = { pass: 'PASS', fail: 'FAIL', 'no answer': 'SKIP' }[result.outcome];
  console.log(`${mark}  ${String(i + 1).padStart(2)}/${cases.length}  ${test.id}  (${result.seconds.toFixed(1)} s)`);
  for (const problem of result.problems) console.log(`        - ${problem}`);
}

const report = toMarkdown(results, { model: process.env.MODEL ?? 'unknown', minScore: MIN_SCORE });
await mkdir('results', { recursive: true });
await writeFile('results/latest.md', report.markdown);
await writeFile('results/latest.json', JSON.stringify(results, null, 2));

console.log(`\n${report.headline}\nFull report: evals/results/latest.md\n`);
process.exit(report.ok ? 0 : 1);

// ------------------------------------------------------------------------------------------------

async function runCase(test) {
  const user = users[test.user];
  let actual = { answer: '', tools: [], sources: [], card: null, status: '', seconds: 0 };
  try {
    const before = await user.snapshot();
    const chatId = await user.newChat();
    for (const message of test.ask) actual = await user.say(chatId, message);
    const after = await user.snapshot();
    actual.changed = Object.keys(before)
      .filter(k => before[k] !== after[k])
      .map(k => `${k} changed from ${before[k]} to ${after[k]} without a Confirm`)
      .join(', ');
  } catch (error) {
    return { ...summary(test, actual), outcome: 'no answer', problems: [error.message] };
  }

  if (!actual.answer || isOutage(actual.answer))
    return { ...summary(test, actual), outcome: 'no answer', problems: ['the AI was unavailable'] };

  const problems = check(test.expect, actual);
  return { ...summary(test, actual), outcome: problems.length ? 'fail' : 'pass', problems };
}

function summary(test, actual) {
  return { id: test.id, group: test.group, ask: test.ask, answer: actual.answer, tools: actual.tools, card: actual.card?.summaryEn ?? null, seconds: actual.seconds };
}

/** This month's bill, last month's (overdue for Rahul) and the one before, by name. */
async function billMonths() {
  const { bills } = await users.rahul.call('GET', '/api/account/me');
  const name = bill => ({ name: new Date(bill.period + 'T00:00:00Z').toLocaleString('en', { month: 'long', timeZone: 'UTC' }) });
  const [current, last, twoAgo] = bills;
  if (last.status !== 'Overdue') fail('The demo data is not as expected: last month\'s bill should be overdue for Rahul.');
  return { current: name(current), last: name(last), twoAgo: name(twoAgo) };
}

async function waitForApi() {
  process.stdout.write('Starting the app');
  for (let i = 0; i < 60; i++) {
    if (await fetch(`${API}/health`).then(r => r.ok, () => false)) return console.log(' ready.');
    process.stdout.write('.');
    await sleep(2000);
  }
  fail('\nThe API did not start. See: docker compose -f docker-compose.evals.yml logs api');
}

async function waitForKnowledgeBase() {
  const admin = await Customer.login(API, 'admin@demo.qa');
  process.stdout.write('Preparing the help articles');
  for (let i = 0; i < 90; i++) {
    const articles = await admin.call('GET', '/api/knowledge');
    if (articles.every(a => a.status !== 'Pending')) {
      const keywordOnly = articles.filter(a => a.indexingError).length;
      console.log(` ready.${keywordOnly ? ` Note: ${keywordOnly} of ${articles.length} have keyword search only.` : ''}`);
      return;
    }
    process.stdout.write('.');
    await sleep(2000);
  }
  console.log(' still not finished, continuing anyway.');
}

function fail(message) {
  console.error(message);
  process.exit(2);
}
