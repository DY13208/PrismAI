import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js';
import {StreamableHTTPServerTransport} from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import {z} from 'zod';

const {name, version} = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
const {PORT = '3000', MCP_TOKEN} = process.env;

function create() {
  const server = new McpServer({name, version});
  server.registerTool(
    'echo',
    {
      title: '示例工具',
      description: '原样返回一段文字。用真实工具替换它，并写清楚什么时候使用。',
      inputSchema: {text: z.string().describe('要返回的文字')},
    },
    async ({text}) => ({content: [{type: 'text', text}]}),
  );
  return server;
}

// 每次请求互不影响，所以可以随时重启。客户的授权由棱镜平台检查，MCP_TOKEN 只用来确认请求来自平台。
createServer(async (req, res) => {
  if (new URL(req.url, 'http://localhost').pathname !== '/mcp') return res.writeHead(404).end();
  if (MCP_TOKEN && req.headers.authorization !== `Bearer ${MCP_TOKEN}`) return res.writeHead(401).end();
  const server = create();
  const transport = new StreamableHTTPServerTransport({sessionIdGenerator: undefined, enableJsonResponse: true});
  res.on('close', () => server.close());
  await server.connect(transport);
  await transport.handleRequest(req, res);
}).listen(Number(PORT), () => console.error(`${name} ${version}: http://localhost:${PORT}/mcp`));
