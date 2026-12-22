import assert from 'node:assert/strict';
import test from 'node:test';
import { chat, keysFrom } from '../server/chat.js';

const env = { GROQ_API_KEY: 'one', VITE_GROQ_API_KEY2: 'two', OTHER: 'x' };
const answer = (content) => new Response(JSON.stringify({ choices: [{ message: { content } }] }));

test('keys are found under both names', () => assert.deepEqual(keysFrom(env), ['one', 'two']));

test('a limited key hands over to the next, then to the smaller model', async () => {
  const tried = [];
  const fetcher = async (_, { headers, body }) => {
    tried.push([headers.Authorization, JSON.parse(body).model]);
    return tried.length < 3 ? new Response('', { status: 429 }) : answer('See [a.ts:1].');
  };
  const result = await chat({ question: 'hi', passages: [{ path: 'a.ts', start: 1, end: 1, text: '1| x' }] }, { env, visitor: 'a', fetcher });
  assert.deepEqual(result, { status: 200, body: { answer: 'See [a.ts:1].' } });
  assert.deepEqual(tried, [['Bearer one', 'openai/gpt-oss-120b'], ['Bearer two', 'openai/gpt-oss-120b'], ['Bearer one', 'openai/gpt-oss-20b']]);
});

test('failures are errors with a plain reason', async () => {
  const busy = await chat({ question: 'hi' }, { env, visitor: 'b', fetcher: async () => new Response('', { status: 429, headers: { 'retry-after': '7' } }) });
  assert.equal(busy.status, 503);
  assert.match(busy.body.error, /7 seconds/);
  assert.equal((await chat({ question: ' ' }, { env })).status, 400);
  assert.equal((await chat({ question: 'hi' }, { env: {} })).status, 503);
});

test('one visitor cannot use up the quota', async () => {
  const fetcher = async () => answer('ok');
  for (let i = 0; i < 12; i += 1) assert.equal((await chat({ question: 'hi' }, { env, visitor: 'c', fetcher })).status, 200);
  assert.equal((await chat({ question: 'hi' }, { env, visitor: 'c', fetcher })).status, 429);
});
