import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));

test('reports the package version to clients and the provider', async t => {
  const client = new Client({ name: 'test', version: '1' });
  t.after(() => client.close());
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: ['--import', './fixtures/user-agent.js', 'build/index.js'],
    env: { npm_package_version: '9.9.9' },
  }));
  assert.deepEqual(client.getServerVersion(), { name: 'pubmed-mcp-server', version });
  const result = await client.callTool({ name: 'pubmed_articles', arguments: { method: 'search_keywords', keywords: 'example' } });
  assert.ok(result.content[0].text.includes('sent PubMed-MCP-Server/' + version + ';'), result.content[0].text);
});
