import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const client = new Client({ name: 'test', version: '1' });
const name = 'pubmed_articles';
before(async () => {
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: ['--import', './fixtures/api.js', 'build/index.js'],
  }));
  assert.deepEqual((await client.listTools()).tools.map(tool => tool.name), [name]);
});
after(() => client.close());

async function call(method, args = {}) {
  const result = await client.callTool({ name, arguments: { method, ...args } });
  const text = result.content[0].text;
  if (result.isError) throw new Error(text);
  return JSON.parse(text);
}

test('fetches metadata in one batch and restores search order and inline text', async () => {
  const rows = await call('search_keywords', { keywords: 'example', num_results: 2 });
  assert.deepEqual(rows.map(row => row.pmid), ['2', '1']);
  assert.equal(rows[0].title, 'Text in order');
  assert.equal(rows[0].abstract, 'One two three');
  assert.equal(rows[0].journal, 'Journal');
  assert.equal(rows[0].publication_date, '2025');
  assert.deepEqual(rows[0].authors, ['Smith, Jo']);
});

test('distinguishes empty results from request and input errors', async () => {
  assert.deepEqual(await call('search_keywords', { keywords: 'empty' }), []);
  await assert.rejects(call('search_keywords', { keywords: 'offline' }), /offline/);
  await assert.rejects(call('search_keywords', { keywords: 'invalid' }), /bad query/);
  await assert.rejects(call('get_article_metadata', { pmid: 'no' }), /Invalid PMID/);
  await assert.rejects(call('search_advanced', { start_date: '2025/02/29' }), /YYYY/);
});

test('keeps book chapters and articles when PubMed reports a search notice', async () => {
  const rows = await call('search_keywords', { keywords: 'mixed' });
  assert.deepEqual(rows.map(row => row.title), ['Chapter', 'Article']);
  assert.equal(rows[0].journal, 'Collected Works');
  assert.equal(rows[0].publication_date, '2024');
});

test('rejects an unsupported field even if the remaining terms matched', async () => {
  for (const keywords of ['field-0', 'field-1']) {
    await assert.rejects(call('search_keywords', { keywords }), /FieldNotFound/);
  }
});

test('preserves the article array while surfacing unmatched phrases', async () => {
  const result = await client.callTool({ name, arguments: { method: 'search_keywords', keywords: 'mixed' } });
  assert.equal(JSON.parse(result.content[0].text).length, 2);
  assert.match(result.content[1].text, /could not match/);
  assert.deepEqual(result._meta.unmatched_phrases, ['term']);
});
