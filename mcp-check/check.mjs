// Connects to the MCP server with the official MCP client, the same way another AI app would,
// uses every tool, and then tries to do things a read-only key must not be able to do.
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const API = process.env.API_URL ?? 'http://localhost:5080';
let failed = 0;

function check(name, ok, detail = '') {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
}

const call = (method, path, token, body) =>
  fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body)
  });

const login = async email => (await (await call('POST', '/api/auth/login', null, { email, password: 'Demo@123' })).json()).token;

async function connect(key) {
  const client = new Client({ name: 'mcp-check', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL('/mcp', API), { requestInit: { headers: { Authorization: `Bearer ${key}` } } }));
  return client;
}

async function use(client, name, args = {}) {
  const result = await client.callTool({ name, arguments: args });
  return { error: result.isError === true, text: result.content.map(c => c.text ?? '').join('\n') };
}

// ---------------------------------------------------------------- a normal AI app
const rahulLogin = await login('rahul@demo.qa');
const rahulKey = (await (await call('POST', '/api/mcp-key', rahulLogin)).json()).key;
const fatimaKey = (await (await call('POST', '/api/mcp-key', await login('fatima@demo.qa'))).json()).key;
const rahul = await connect(rahulKey);

const { tools } = await rahul.listTools();
console.log(`\nTools: ${tools.map(t => t.name).join(', ')}\n`);
check('6 tools, and all are marked read-only', tools.length === 6 && tools.every(t => t.annotations?.readOnlyHint === true));
check('no tool asks which customer to read', tools.every(t => !/customer|user|account|email/i.test(Object.keys(t.inputSchema.properties ?? {}).join())));

const account = await use(rahul, 'get_account_summary');
check('account summary', account.text.includes('Smart 50'));
check('the full phone number is not sent', !account.text.replace(/\D/g, '').includes('33987720') && account.text.includes('7720'));
const bills = await use(rahul, 'get_recent_bills');
const overdue = JSON.parse(bills.text).filter(b => b.isOverdue);
check('bills say which one is overdue', overdue.length === 1, overdue[0]?.month);
check('plans', (await use(rahul, 'list_available_plans')).text.includes('SMART-150'));
check('tickets', !(await use(rahul, 'get_my_tickets')).error);
check('refunds', !(await use(rahul, 'get_my_refunds')).error);
check('help centre search', !(await use(rahul, 'search_help_centre', { query: 'roaming pack' })).error);
check('an empty search gives a clear error', (await use(rahul, 'search_help_centre', { query: ' ' })).error);

const fatima = await connect(fatimaKey);
check('another key reads another customer', (await use(fatima, 'get_account_summary')).text.includes('Fatima'));

// ---------------------------------------------------------------- what must NOT work
const ping = { jsonrpc: '2.0', id: 1, method: 'tools/list' };
const status = async (...args) => (await call(...args)).status;
check('no key: refused', (await status('POST', '/mcp', null, ping)) === 401);
check('wrong key: refused', (await status('POST', '/mcp', rahulKey.slice(0, -4) + 'AAAA', ping)) === 401);
check('a normal login token does not work as a key', (await status('POST', '/mcp', rahulLogin, ping)) === 401);
check('the key cannot start a chat', (await status('POST', '/api/conversations/start', rahulKey, { language: 'en' })) === 401);
check('the key cannot open the live chat connection', (await status('POST', '/hubs/support/negotiate?negotiateVersion=1', rahulKey)) === 401);
check('the key cannot press Confirm', (await status('POST', '/api/actions/00000000-0000-0000-0000-000000000000/confirm', rahulKey, {})) === 401);
check('the key cannot read or delete memory notes', (await status('GET', '/api/memory', rahulKey)) === 401 && (await status('DELETE', '/api/memory', rahulKey)) === 401);
check('the key cannot create another key', (await status('POST', '/api/mcp-key', rahulKey)) === 401);
check('staff cannot create a customer key', (await status('POST', '/api/mcp-key', await login('sara@demo.qa'))) === 403);

await rahul.close();
await fatima.close();
console.log(failed ? `\n${failed} check(s) failed.` : '\nAll checks passed.');
process.exit(failed ? 1 : 0);
