# ${REPO_NAME}

${REPO_DESCRIPTION}

这个仓库由棱镜 AI 的模板创建，用来开发技能、AI 专家和 MCP 服务。推送后平台会自动读取，存为草稿，由管理员检查后发布。

## 目录

| 目录 | 内容 |
| --- | --- |
| `skills/<英文名>/` | 一个文件夹一个技能 |
| `experts/<英文名>/` | 一个文件夹一个 WorkBuddy 专家 |
| `mcp/<英文名>/` | 一个文件夹一个 MCP 服务 |
| `.codebuddy/skills/prism-dev/` | 开发规范、模板和检查脚本，请勿修改 |
| `AGENTS.md` | 给 AI 工具看的规则，团队自己的要求写在这里 |

## 开始开发

用 WorkBuddy、Claude Code 或 Codex 打开这个文件夹，直接说要做什么，例如：

> 按棱镜规范新建一个技能，读取订单表并生成日报。

也可以手动复制 `.codebuddy/skills/prism-dev/templates/` 里的模板。

## 推送前检查

需要 Node.js 20 或更高版本。

```
node .codebuddy/skills/prism-dev/scripts/check.mjs
```

没有「✗」就可以提交和推送。改过的产品要升高版本号，否则平台不会更新。

## 授权 key

key 发给客户，不写在代码里，也不需要给每个技能单独申请。流程见 [授权说明](.codebuddy/skills/prism-dev/references/license.md)。
