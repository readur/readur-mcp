import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import express from 'express';

import { ReadurClient } from './client/readur.js';
import type { ReadurConfig } from './config.js';
import { formatError } from './errors/index.js';
import { allTools, allHandlers, toMcpTools } from './tools/index.js';

function buildServer(client: ReadurClient): Server {
  const server = new Server(
    { name: 'readur-mcp', version: '1.0.0' },
    { capabilities: { tools: {} } },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: toMcpTools(allTools),
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;

    const handler = allHandlers[name];
    if (!handler) {
      return {
        content: [{ type: 'text' as const, text: `Unknown tool: ${name}` }],
        isError: true,
      };
    }

    try {
      return await handler(client, args ?? {});
    } catch (error) {
      return formatError(error, name);
    }
  });

  return server;
}

async function startStdio(client: ReadurClient): Promise<void> {
  const server = buildServer(client);
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

async function startSse(client: ReadurClient, config: ReadurConfig): Promise<void> {
  const { port, host } = config;
  const app = express();
  app.use(express.json());

  const transports = new Map<string, SSEServerTransport>();

  app.get('/sse', async (_req, res) => {
    const transport = new SSEServerTransport('/messages', res);
    const sessionId = transport.sessionId;
    transports.set(sessionId, transport);

    transport.onclose = () => {
      transports.delete(sessionId);
    };

    const server = buildServer(client);
    await server.connect(transport);
  });

  app.post('/messages', async (req, res) => {
    const sessionId = req.query.sessionId as string | undefined;
    if (!sessionId) {
      res.status(400).send('Missing sessionId parameter');
      return;
    }

    const transport = transports.get(sessionId);
    if (!transport) {
      res.status(404).send('Session not found');
      return;
    }

    await transport.handlePostMessage(req, res, req.body);
  });

  app.listen(port, host, () => {
    console.error(`Readur MCP SSE server listening on http://${host}:${port}`);
    console.error(`  SSE endpoint: GET  http://${host}:${port}/sse`);
    console.error(`  Messages:     POST http://${host}:${port}/messages`);
  });

  process.on('SIGINT', async () => {
    for (const [sessionId, transport] of transports) {
      await transport.close();
      transports.delete(sessionId);
    }
    process.exit(0);
  });
}

export async function createServer(config: ReadurConfig): Promise<void> {
  const client = new ReadurClient(config);

  if (config.transport === 'sse') {
    await startSse(client, config);
  } else {
    await startStdio(client);
  }
}
