import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';

import { ReadurClient } from './client/readur.js';
import type { ReadurConfig } from './config.js';
import { formatError } from './errors/index.js';
import { allTools, allHandlers, toMcpTools } from './tools/index.js';

/**
 * Create and start the Readur MCP server.
 *
 * Instantiates a ReadurClient from the provided configuration, registers
 * all tool definitions and their handlers with the MCP Server, then
 * connects via the stdio transport.
 */
export async function createServer(config: ReadurConfig): Promise<void> {
  const client = new ReadurClient(config);

  const server = new Server(
    { name: 'readur-mcp', version: '1.0.0' },
    { capabilities: { tools: {} } },
  );

  // Register the ListTools handler -- returns every tool definition
  // converted to the MCP SDK Tool format.
  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: toMcpTools(allTools),
  }));

  // Register the CallTool handler -- dispatches to the correct handler
  // based on the tool name and returns the result or a formatted error.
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

  // Transport selection -- only stdio is supported at this time.
  if (config.transport === 'sse') {
    console.error(
      'Warning: SSE transport is not yet supported. Falling back to stdio transport.',
    );
  }

  const transport = new StdioServerTransport();
  await server.connect(transport);
}
