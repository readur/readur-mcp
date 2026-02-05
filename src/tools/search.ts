import { z } from 'zod';
import { defineTool } from './schemas.js';
import {
  searchQuerySchema,
  paginationSchema,
  statusFilterSchema,
  mimeTypeFilterSchema,
} from './validators.js';
import { formatError } from '../errors/index.js';
import type { ReadurClient } from '../client/readur.js';

// ==================== Tool Definitions ====================

const searchDocumentsTool = defineTool({
  name: 'search_documents',
  description:
    'Search documents by text query with optional filtering by MIME type and status. ' +
    'Returns matching documents with relevance scores and text snippets showing where the query matched.',
  inputSchema: z.object({
    query: searchQuerySchema,
    ...paginationSchema.shape,
    mimeType: mimeTypeFilterSchema,
    status: statusFilterSchema,
  }),
  annotations: { readOnlyHint: true, title: 'Search Documents' },
});

const enhancedSearchTool = defineTool({
  name: 'enhanced_search',
  description:
    'Perform an enhanced search with richer results including relevance scores, text snippets, ' +
    'and query suggestions for refining searches. Supports filtering by MIME type and tag.',
  inputSchema: z.object({
    query: searchQuerySchema,
    ...paginationSchema.shape,
    mimeType: mimeTypeFilterSchema,
    tag: z.string().optional().describe('Filter results by tag'),
  }),
  annotations: { readOnlyHint: true, title: 'Enhanced Search' },
});

const getSearchFacetsTool = defineTool({
  name: 'get_search_facets',
  description:
    'Get available search facets for filtering. Returns MIME types and tags present in the ' +
    'document collection along with their document counts. Useful for discovering filter values ' +
    'before running a search.',
  inputSchema: z.object({}),
  annotations: { readOnlyHint: true, title: 'Get Search Facets' },
});

// ==================== Handler Functions ====================

async function handleSearchDocuments(
  client: ReadurClient,
  args: unknown,
): Promise<{ content: Array<{ type: 'text'; text: string }>; isError?: boolean }> {
  try {
    const parsed = searchDocumentsTool.inputSchema.parse(args);
    const result = await client.searchDocuments(parsed);
    const lines: string[] = [
      `Search results for "${parsed.query}" (page ${result.page}/${result.totalPages}, total: ${result.total}):`,
      '',
    ];

    if (result.data.length === 0) {
      lines.push('No documents matched your query.');
    } else {
      for (const item of result.data) {
        lines.push(`- [${item.document.id}] ${item.document.title} (score: ${item.score.toFixed(2)})`);
        lines.push(`  Status: ${item.document.status} | Type: ${item.document.mimeType}`);
        if (item.snippet) {
          lines.push(`  Snippet: ${item.snippet}`);
        }
        lines.push('');
      }
    }

    return { content: [{ type: 'text' as const, text: lines.join('\n') }] };
  } catch (error) {
    return formatError(error, 'search_documents');
  }
}

async function handleEnhancedSearch(
  client: ReadurClient,
  args: unknown,
): Promise<{ content: Array<{ type: 'text'; text: string }>; isError?: boolean }> {
  try {
    const parsed = enhancedSearchTool.inputSchema.parse(args);
    const result = await client.enhancedSearch(parsed);
    const totalPages = result.pageSize > 0 ? Math.ceil(result.total / result.pageSize) : 1;
    const lines: string[] = [
      `Enhanced search for "${parsed.query}" (page ${result.page}/${totalPages}, total: ${result.total}):`,
      '',
    ];

    if (result.results.length === 0) {
      lines.push('No documents matched your query.');
    } else {
      for (const item of result.results) {
        lines.push(`- [${item.document.id}] ${item.document.title} (score: ${item.score.toFixed(2)})`);
        lines.push(`  Status: ${item.document.status} | Type: ${item.document.mimeType}`);
        if (item.snippet) {
          lines.push(`  Snippet: ${item.snippet}`);
        }
        lines.push('');
      }
    }

    if (result.suggestions.length > 0) {
      lines.push('Suggestions:');
      for (const suggestion of result.suggestions) {
        lines.push(`  - ${suggestion}`);
      }
    }

    return { content: [{ type: 'text' as const, text: lines.join('\n') }] };
  } catch (error) {
    return formatError(error, 'enhanced_search');
  }
}

async function handleGetSearchFacets(
  client: ReadurClient,
  args: unknown,
): Promise<{ content: Array<{ type: 'text'; text: string }>; isError?: boolean }> {
  try {
    const _parsed = getSearchFacetsTool.inputSchema.parse(args);
    const facets = await client.getSearchFacets();
    const lines: string[] = ['Search Facets', ''];

    lines.push('MIME Types:');
    if (facets.mimeTypes.length === 0) {
      lines.push('  (none)');
    } else {
      for (const facet of facets.mimeTypes) {
        lines.push(`  - ${facet.value} (${facet.count} document${facet.count === 1 ? '' : 's'})`);
      }
    }

    lines.push('');
    lines.push('Tags:');
    if (facets.tags.length === 0) {
      lines.push('  (none)');
    } else {
      for (const facet of facets.tags) {
        lines.push(`  - ${facet.value} (${facet.count} document${facet.count === 1 ? '' : 's'})`);
      }
    }

    return { content: [{ type: 'text' as const, text: lines.join('\n') }] };
  } catch (error) {
    return formatError(error, 'get_search_facets');
  }
}

// ==================== Exports ====================

/**
 * All search tool definitions for MCP registration.
 */
export const searchTools = [
  searchDocumentsTool,
  enhancedSearchTool,
  getSearchFacetsTool,
];

/**
 * Union type of all search tool names.
 */
export type SearchToolName = (typeof searchTools)[number]['name'];

/**
 * Map of search tool names to their handler functions.
 * Each handler accepts a ReadurClient and the parsed arguments,
 * returning MCP-compatible text content.
 */
export const searchHandlers: Record<
  string,
  (client: ReadurClient, args: unknown) => Promise<{ content: Array<{ type: 'text'; text: string }>; isError?: boolean }>
> = {
  search_documents: handleSearchDocuments,
  enhanced_search: handleEnhancedSearch,
  get_search_facets: handleGetSearchFacets,
};
