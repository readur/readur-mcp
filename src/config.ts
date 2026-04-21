import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

/**
 * Resolved configuration for the Readur MCP server.
 */
export interface ReadurConfig {
  url: string;
  token?: string;
  username?: string;
  password?: string;
  transport: 'stdio' | 'sse';
  port: number;
  host: string;
}

/**
 * Shape of the JSON config file at ~/.config/readur-mcp/config.json
 */
interface ConfigFile {
  url?: string;
  token?: string;
  username?: string;
  password?: string;
  transport?: 'stdio' | 'sse';
  port?: number;
  host?: string;
}

/**
 * Parsed CLI arguments
 */
interface CliArgs {
  url?: string;
  token?: string;
  username?: string;
  password?: string;
  transport?: string;
  port?: string;
  host?: string;
  help?: boolean;
}

/**
 * Parse CLI arguments from the process argv array.
 * Supports long-form flags: --url, --token, --username, --password, --transport, --help
 */
function parseCliArgs(args: string[]): CliArgs {
  const result: CliArgs = {};

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const nextArg = args[i + 1];

    switch (arg) {
      case '--url':
        if (!nextArg || nextArg.startsWith('--')) {
          console.error('Error: --url requires a value.');
          process.exit(1);
        }
        result.url = nextArg;
        i++;
        break;
      case '--token':
        if (!nextArg || nextArg.startsWith('--')) {
          console.error('Error: --token requires a value.');
          process.exit(1);
        }
        result.token = nextArg;
        i++;
        break;
      case '--username':
        if (!nextArg || nextArg.startsWith('--')) {
          console.error('Error: --username requires a value.');
          process.exit(1);
        }
        result.username = nextArg;
        i++;
        break;
      case '--password':
        if (!nextArg || nextArg.startsWith('--')) {
          console.error('Error: --password requires a value.');
          process.exit(1);
        }
        result.password = nextArg;
        i++;
        break;
      case '--transport':
        if (!nextArg || nextArg.startsWith('--')) {
          console.error('Error: --transport requires a value.');
          process.exit(1);
        }
        result.transport = nextArg;
        i++;
        break;
      case '--port':
        if (!nextArg || nextArg.startsWith('--')) {
          console.error('Error: --port requires a value.');
          process.exit(1);
        }
        result.port = nextArg;
        i++;
        break;
      case '--host':
        if (!nextArg || nextArg.startsWith('--')) {
          console.error('Error: --host requires a value.');
          process.exit(1);
        }
        result.host = nextArg;
        i++;
        break;
      case '--help':
      case '-h':
        result.help = true;
        break;
    }
  }

  return result;
}

/**
 * Attempt to load configuration from the config file.
 * Looks at ~/.config/readur-mcp/config.json.
 * Returns an empty object if no config file is found or if parsing fails.
 */
function loadConfigFile(): ConfigFile {
  const configPath = join(homedir(), '.config', 'readur-mcp', 'config.json');

  try {
    const content = readFileSync(configPath, 'utf-8');
    try {
      return JSON.parse(content) as ConfigFile;
    } catch {
      console.error(`Warning: Config file at ${configPath} contains invalid JSON, ignoring.`);
    }
  } catch (err: unknown) {
    if (err instanceof Error && 'code' in err && (err as NodeJS.ErrnoException).code !== 'ENOENT') {
      console.error(`Warning: Could not read config file at ${configPath}: ${err.message}`);
    }
  }

  return {};
}

/**
 * Print usage help to stdout and return.
 */
export function printHelp(): void {
  console.log(`
Readur MCP Server

Usage: readur-mcp [options]

Options:
  --url <url>               Readur server URL (required, no trailing slash)
  --token <token>           Pre-obtained JWT authentication token
  --username <username>     Username for login-based authentication
  --password <password>     Password for login-based authentication
  --transport <type>        Transport type: stdio or sse (default: stdio)
  --port <port>             Port for SSE transport (default: 3000)
  --host <host>             Host for SSE transport (default: 127.0.0.1)
  -h, --help                Show this help message

Environment Variables:
  READUR_URL                Readur server URL
  READUR_TOKEN              JWT authentication token
  READUR_USERNAME           Username for login
  READUR_PASSWORD           Password for login
  READUR_TRANSPORT          Transport type: stdio or sse
  READUR_PORT               Port for SSE transport
  READUR_HOST               Host for SSE transport

Configuration File:
  Reads from ~/.config/readur-mcp/config.json

  Example config.json:
  {
    "url": "http://localhost:3000",
    "token": "your-jwt-token",
    "transport": "stdio",
    "port": 3000,
    "host": "127.0.0.1"
  }

Priority (highest to lowest):
  1. CLI arguments
  2. Environment variables
  3. Configuration file
  4. Default values

Authentication:
  Either a token (--token / READUR_TOKEN) or both username and password
  (--username + --password / READUR_USERNAME + READUR_PASSWORD) must be provided.
`);
}

/**
 * Load and validate configuration from all sources.
 *
 * Priority: CLI args > environment variables > config file > defaults.
 *
 * Returns the resolved ReadurConfig, or null if --help was requested
 * (after printing usage information).
 *
 * Exits the process with an error if:
 * - READUR_URL is not provided from any source
 * - Neither token nor username+password credentials are provided
 */
export function loadConfig(args: string[] = process.argv.slice(2)): ReadurConfig | null {
  const cli = parseCliArgs(args);

  if (cli.help) {
    printHelp();
    return null;
  }

  const file = loadConfigFile();

  // Resolve URL: CLI > env > config file (no default -- URL is required)
  const url = cli.url ?? process.env.READUR_URL ?? file.url;

  if (!url) {
    console.error('Error: Readur server URL is required.');
    console.error(
      'Provide it via --url, READUR_URL environment variable, or config file.',
    );
    console.error('Run with --help for usage information.');
    process.exit(1);
  }

  // Remove any trailing slashes from the URL
  const normalizedUrl = url.replace(/\/+$/, '');

  // Resolve authentication credentials
  const token = cli.token ?? process.env.READUR_TOKEN ?? file.token;
  const username = cli.username ?? process.env.READUR_USERNAME ?? file.username;
  const password = cli.password ?? process.env.READUR_PASSWORD ?? file.password;

  // Validate that we have some form of authentication
  const hasToken = token !== undefined && token !== '';
  const hasCredentials =
    username !== undefined &&
    username !== '' &&
    password !== undefined &&
    password !== '';

  if (!hasToken && !hasCredentials) {
    console.error('Error: Authentication is required.');
    console.error(
      'Provide either a token (--token / READUR_TOKEN) or both username and password',
    );
    console.error('(--username + --password / READUR_USERNAME + READUR_PASSWORD).');
    console.error('Run with --help for usage information.');
    process.exit(1);
  }

  // Resolve transport
  const transportValue =
    cli.transport ?? process.env.READUR_TRANSPORT ?? file.transport ?? 'stdio';
  if (transportValue && transportValue !== 'stdio' && transportValue !== 'sse') {
    console.error(`Error: Invalid transport "${transportValue}". Must be "stdio" or "sse".`);
    process.exit(1);
  }
  const transport: 'stdio' | 'sse' = transportValue === 'sse' ? 'sse' : 'stdio';

  // Resolve port and host (only relevant for SSE transport)
  const portValue = cli.port ?? process.env.READUR_PORT ?? file.port?.toString();
  const port = portValue ? parseInt(portValue, 10) : 3000;
  if (isNaN(port) || port < 0 || port > 65535) {
    console.error(`Error: Invalid port "${portValue}". Must be a number between 0 and 65535.`);
    process.exit(1);
  }

  const host = cli.host ?? process.env.READUR_HOST ?? file.host ?? '127.0.0.1';

  const config: ReadurConfig = {
    url: normalizedUrl,
    transport,
    port,
    host,
  };

  if (hasToken) {
    config.token = token;
  }

  if (hasCredentials) {
    config.username = username;
    config.password = password;
  }

  return config;
}
