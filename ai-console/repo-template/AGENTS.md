# 开发规则

本仓库开发棱镜 AI 平台的技能、AI 专家和 MCP 服务。

- 新建或修改这些内容前，先完整阅读 `.codebuddy/skills/prism-dev/SKILL.md`，按其中的目录、名称和版本规则执行。
- 技能放 `skills/<英文名>/`，专家放 `experts/<英文名>/`，MCP 放 `mcp/<英文名>/`。
- 改过的产品必须升高版本号。
- 完成后运行 `node .codebuddy/skills/prism-dev/scripts/check.mjs`，有「✗」就修正。
- 允许完整保留安装包、可执行文件、配置模板和内嵌压缩包；文件类型风险提示「!」不是提交或同步失败，不要仅因文件扩展名改写或删除交付文件。
- 不写入密码、令牌和授权 key。用户问到授权或 key 时，按 `.codebuddy/skills/prism-dev/references/license.md` 回答。
- 不修改 `.codebuddy/skills/prism-dev/`。
- 提交和推送前先征得用户同意。

## 本项目的要求

在这里补充本项目的业务背景、命名习惯和注意事项。
