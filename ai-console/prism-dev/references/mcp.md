# MCP 服务

平台按以下顺序找第一个存在的文件，读取名称、说明和版本：`server.json`、`mcp.json`、`package.json`、`pyproject.toml`。缺少说明时读取 `README.md` 的第一段。

`name` 是包名和产品标识，保持英文。列表上的中文名写在同一个文件的 `displayName`：

```json
{
  "name": "my-mcp",
  "displayName": { "zh": "服务名称", "en": "Service Name" },
  "version": "1.0.0",
  "description": "用一句话说明这个 MCP 服务提供什么能力。"
}
```

有 `displayName.zh` 时，平台优先显示它。没有这个字段的旧服务继续显示 `name`。

- 必须有版本号。只有 `server.py` 而没有 `pyproject.toml` 时，后续改动无法同步。
- 要用 key 控制使用，服务必须支持 Streamable HTTP，并运行在平台能访问的服务器上。模板就是这种写法。只支持 stdio 的 MCP 只能让客户下载后自己运行，key 管不到。
- 服务应核对来自平台的请求头，例如模板中的 `MCP_TOKEN`，避免别人绕过棱镜直接调用。值由管理员填写在平台上，不要写进代码。
- 传输协议从源码判断：`StdioServerTransport` 是 stdio，`StreamableHTTPServerTransport` 是 Streamable HTTP。Python 的 `mcp.run(transport="…")` 同理。源码里两种都有时平台无法判断，会使用默认值，请管理员在平台上修改。
- `README.md` 写清楚启动命令、需要的环境变量和每个工具的用途。
- 工具名用英文小写加下划线，说明写给模型看：什么时候用、参数是什么、返回什么。
- 会写入、删除或付款的工具，在说明里明确写出后果。
- stdio 服务不要向标准输出打印日志，请用标准错误输出。
