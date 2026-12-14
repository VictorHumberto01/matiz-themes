// A minimal MCP server over stdio with no tools, resources or prompts.
//
// Zed has no extension API for running code while it is open, but it starts
// every MCP server configured in "context_servers" when it opens a project,
// and kills it when the project closes. Answering the protocol's handshake is
// enough for Zed to treat the process as a healthy server, so it stays alive
// exactly as long as Zed needs it. It adds nothing to the agent's context
'use strict';

const readline = require('node:readline');

function serve({ name, version, onClose }) {
  const send = (message) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...message }) + '\n');

  const handlers = {
    initialize: (params) => ({
      protocolVersion: params?.protocolVersion || '2025-06-18',
      capabilities: {},
      serverInfo: { name, version },
    }),
    ping: () => ({}),
    'tools/list': () => ({ tools: [] }),
    'prompts/list': () => ({ prompts: [] }),
    'resources/list': () => ({ resources: [] }),
    'resources/templates/list': () => ({ resourceTemplates: [] }),
  };

  const rl = readline.createInterface({ input: process.stdin, terminal: false });
  rl.on('line', (line) => {
    if (!line.trim()) return;
    let message;
    try {
      message = JSON.parse(line);
    } catch {
      send({ id: null, error: { code: -32700, message: 'Parse error' } });
      return;
    }
    // Notifications (no id) need no answer
    if (message.id === undefined || message.id === null || !message.method) return;
    const handler = handlers[message.method];
    if (handler) send({ id: message.id, result: handler(message.params) });
    else send({ id: message.id, error: { code: -32601, message: `Method not found: ${message.method}` } });
  });
  rl.on('close', onClose);
}

module.exports = { serve };
