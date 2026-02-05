import { z } from 'zod';
import type { Tool, ToolAnnotations } from '@modelcontextprotocol/sdk/types.js';

/**
 * Typed definition of a tool that ties together a name, description,
 * Zod input schema, and optional MCP annotations.
 */
export interface ToolDefinition<T extends z.ZodType> {
  name: string;
  description: string;
  inputSchema: T;
  annotations?: ToolAnnotations;
}

/**
 * Identity function that creates a strongly-typed tool definition.
 * Provides type inference for the input schema while keeping the
 * definition object well-structured.
 */
export function defineTool<T extends z.ZodType>(
  definition: ToolDefinition<T>,
): ToolDefinition<T> {
  return definition;
}

/**
 * Convert a Zod schema to a JSON Schema object using Zod v4's
 * built-in toJSONSchema() method.
 */
export function zodToJsonSchema(schema: z.ZodType): Record<string, unknown> {
  return z.toJSONSchema(schema, { unrepresentable: 'any', reused: 'inline' }) as Record<string, unknown>;
}

/**
 * Convert a ToolDefinition into an MCP SDK Tool object.
 *
 * Transforms the Zod schema into a JSON Schema for the MCP inputSchema
 * field, cleaning up properties that the MCP SDK does not expect.
 */
export function toMcpTool(definition: ToolDefinition<z.ZodObject<z.ZodRawShape>>): Tool {
  const jsonSchema = zodToJsonSchema(definition.inputSchema) as Record<string, unknown>;

  // Remove $schema and additionalProperties to match MCP SDK expectations
  delete jsonSchema.$schema;
  delete jsonSchema.additionalProperties;

  // Ensure required is always an array (empty if no required fields)
  if (!jsonSchema.required) {
    jsonSchema.required = [];
  }

  return {
    name: definition.name,
    description: definition.description,
    inputSchema: jsonSchema as {
      type: 'object';
      properties: { [x: string]: object };
      required?: string[];
    },
    ...(definition.annotations && { annotations: definition.annotations }),
  };
}

/**
 * Convert multiple ToolDefinition objects into MCP SDK Tool objects.
 */
export function toMcpTools(
  definitions: Array<ToolDefinition<z.ZodObject<z.ZodRawShape>>>,
): Tool[] {
  return definitions.map(toMcpTool);
}
