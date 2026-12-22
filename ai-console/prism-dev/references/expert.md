# WorkBuddy 专家包

```
experts/order-analyst/
├── .codebuddy-plugin/plugin.json   清单
├── agents/order-analyst.md         专家的提示词
├── avatars/expert.png              头像，PNG 或 JPG，建议 512×512，不超过 500 KB
├── skills/<技能名>/SKILL.md         可选，专家自带的技能
├── .mcp.json                       可选，专家使用的 MCP
└── README.md                       可选，使用说明
```

模板没有附带头像，请自行放入，否则检查会提醒。

## plugin.json

| 字段 | 要求 |
| --- | --- |
| `name`、`plugin`、`agentName` | 三者相同，小写字母、数字和连字符 |
| `version` | 三段数字，例如 `1.0.0` |
| `expertType` | 单个专家用 `agent`，团队用 `team` |
| `agents` | `["./agents/<agentName>.md"]` |
| `skills` | 有自带技能时填写，例如 `["./skills/order-check"]` |
| `displayName`、`profession`、`displayDescription` | 中英文各一份：`{"zh": "…", "en": "…"}` |
| `avatar` | 头像的相对路径 |
| `tags`、`quickPrompts` | 各 3 项，每项中英文各一份 |
| `defaultInitPrompt` | 与第一条 `quickPrompts` 相同 |
| `dependencies` | 使用 MCP 时填写 `{"mcpServers": "./.mcp.json"}` |

`displayDescription.zh` 建议 40 到 50 字，说清楚能解决什么问题。棱镜 AI 用 `displayName.zh` 作为产品名称，用 `displayDescription.zh` 作为功能说明。

团队专家还需要 `teamInfo` 和 `members`，每位成员在 `agents/` 下各有一个文件。

## agents/<agentName>.md

- 开头的 YAML 里 `name` 必须等于 `agentName`。
- `description` 写清楚什么情况下应该启用这位专家。
- 不要声明 `tools`，否则会限制专家可用的工具。
- 正文写身份、工作步骤、输出格式和边界。
