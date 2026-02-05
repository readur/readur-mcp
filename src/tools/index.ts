/**
 * Barrel export for all tool modules.
 *
 * Re-exports every individual tool array and handler map, plus combined
 * `allTools` and `allHandlers` aggregates that the MCP server can register
 * in a single call.
 */

import type { ReadurClient } from '../client/readur.js';

// ==================== Re-exports from individual modules ====================

export { documentTools, documentHandlers } from './documents.js';
export type { DocumentToolName } from './documents.js';

export { searchTools, searchHandlers } from './search.js';
export type { SearchToolName } from './search.js';

export { labelTools, labelHandlers } from './labels.js';

export { statusTools, statusHandlers } from './status.js';

// Re-export schema / validator utilities so consumers only need one import path
export { defineTool, zodToJsonSchema, toMcpTool, toMcpTools } from './schemas.js';
export type { ToolDefinition } from './schemas.js';
export {
  documentIdSchema,
  labelIdSchema,
  paginationSchema,
  sortSchema,
  statusFilterSchema,
  mimeTypeFilterSchema,
  searchQuerySchema,
} from './validators.js';

// ==================== Combined aggregates ====================

import { documentTools, documentHandlers } from './documents.js';
import { searchTools, searchHandlers } from './search.js';
import { labelTools, labelHandlers } from './labels.js';
import { statusTools, statusHandlers } from './status.js';

/**
 * Every tool definition across all modules, merged into a single flat array.
 * Pass this to `toMcpTools()` to generate the MCP SDK `Tool[]` for server
 * registration.
 */
export const allTools = [
  ...documentTools,
  ...searchTools,
  ...labelTools,
  ...statusTools,
];

/**
 * Handler type shared by every tool handler map.
 */
export type ToolHandler = (
  client: ReadurClient,
  args: unknown,
) => Promise<{ content: Array<{ type: 'text'; text: string }>; isError?: boolean }>;

/**
 * Combined handler map keyed by tool name. Look up any tool name to get
 * its handler function, which accepts a `ReadurClient` and the parsed
 * arguments and returns MCP-compatible text content.
 */
export const allHandlers: Record<string, ToolHandler> = {
  ...documentHandlers,
  ...searchHandlers,
  ...labelHandlers,
  ...statusHandlers,
};
