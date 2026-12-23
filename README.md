# 技能库 for DSH（Agency + GameDev）

把两个上游技能库合并进一个 DeepSeek Harness（DSH）技能库：浏览、按项目推荐、一键安装，并在新项目首次打开时自动挑选最匹配的技能。

- [agency-agents](https://github.com/msitarzewski/agency-agents)：283 个专家角色（MIT）。
- [awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills)：83 个游戏开发技能，其中 82 个技能分布在 12 个引擎/领域分组，另有 1 个 `router` 入口技能（Apache-2.0）。

- 包名：`@local/dsh-agency-skills`
- 版本：`0.2.0`
- 内置数据：共 **366 个技能、26 个领域、2 个来源**
  - agency-agents `dca2ec4`，283 个以 `agency-` 开头的技能、18 个领域
  - awesome-gamedev-agent-skills `2edd54a`（3.1.0），83 个保留原始 slug 的技能、8 个引擎/领域分组
- 运行方式：纯本地；Host 与 Client 都是无构建的 CommonJS，无 npm 运行依赖

> 两个上游的技能都是提示词／工作流文档（GameDev 技能还带有参考文档、脚本和素材文件），不是独立的后台代理程序。本插件负责管理这些技能文件；真正的推理仍由 DSH 的模型和 `skill` 工具完成。

## 能做什么

打开 DSH 主界面左侧栏的 **技能库**（层叠方块图标）：

1. **浏览与搜索**：366 个技能，可按来源（Agency 角色 / GameDev 技能）、领域和已安装状态筛选；搜索英文名、slug、描述、中文别名与来源（比如“前端”“代码审查”“Godot”“存档”“肉鸽”）。Agency 有 68 个常用角色的中文别名；GameDev 的 83 个技能均有中文别名并附引擎/分组别名。短英文词按词边界匹配，避免把 AI 误命中 detail、claims 这类子串；名称、slug、别名优先于描述，结果按相关度排序。
2. **按项目推荐**：自动读取当前会话所在项目，扫描文件与依赖后给出带理由的推荐。除了原来的语言/框架/数据库等信号，还会识别 Godot、Unity、Unreal、Roblox、Phaser、PixiJS、three.js、Ebitengine、Bevy、Defold、LÖVE 与 pygame 工程。
3. **安装到项目**：写入 `<项目>/.dsh/skills/<slug>/`。GameDev 技能除了 `SKILL.md` 外，还会把上游随附的 `references/`、`scripts/`、`assets/` 等文本文件一起复制，保证安装后的技能仍能引用自己的参考文档和脚本。DSH 的文件监听会发现新技能，之后即可在对话里调用。
4. **查看技能原文**：在详情弹窗里预览 `SKILL.md` 的完整正文（去掉 frontmatter），并看到来源和随附文件数量，再决定是否安装。
5. **安全卸载**：仅当 slug 在内置库中，且该技能由本插件安装的每个文件（`SKILL.md` 及 GameDev 随附文件）仍与内置内容完全一致时，才删除这些文件；自建技能、被修改过的文件以及 junction/symlink 都会拒绝卸载。不会递归删除未知文件，卸载前有确认弹窗。
6. **新项目自动挑选**：每个项目第一次出现根会话时，按匹配分数自动安装前 N 个（默认 2 个，可在面板里设为 1–3 个或关闭）。只执行一次，且不会覆盖已有文件。

## 怎么用

### 1. 在 DSH 里选技能

- 打开左侧栏的 **技能库**，确认顶部「当前项目」是否正确。默认跟随 DSH 最近的根会话工作目录；如果不对，用「更换查看目录」输入项目的绝对路径。手动目录只对本次面板打开期间生效，不写入浏览器存储；刷新或重开后恢复跟随当前会话。
- 「为你推荐」里的每张卡片都显示来源和匹配理由。可以直接安装单个技能，也可以点「安装全部推荐」。
- 想自己找技能时，在下方技能库搜索，或点来源/领域标签。点卡片可看技能原文和随附文件数量。
- 「已安装」标签页只显示当前项目里由本插件管理的技能；卡片右下角的垃圾桶按钮用于卸载（会先确认）。

安装后，在对话里直接点名技能即可，例如：

```text
请使用 agency-codebase-onboarding-engineer 带我快速读懂这个项目。
用 agency-code-reviewer 检查这次改动，并按严重程度列出问题。
用 godot-gdscript 和 godot-nodes-scenes 帮我实现并检查这个 Godot 4 场景。
用 game-loop 把这个游戏点子做成可玩的原型，并用 web-game-playtest 验证。
```

也可以在 Agent 需要某项专长时让其自行调用 `skill` 工具。技能名就是卡片上的 slug：Agency 的保留 `agency-` 前缀，GameDev 的保留上游原名（如 `godot-gdscript`、`router`）。首次安装后如果当前会话的技能清单还没刷新，可以新开一个会话再使用。

> 升级到 0.2.0 不会让已经初始化过的项目重新自动挑选。已有项目会继续保留原来的自动安装结果；需要游戏开发技能时可以在面板的「GameDev 技能」来源里手动安装。只有新增的项目或尚未初始化的项目才会按新规则自动挑选。

### 2. 自动安装设置

- **为新项目自动安装**：默认开启。开启时，首次识别到某个项目会自动装得分最高的 `autoMax` 个技能（默认 2；最大 3）。例如新的 Godot 工程会安装 `router` 与 `godot-gdscript`（连同参考文件）；Unity 工程会安装 `router` 与 `unity-csharp-scripting`；游戏相关的其他工程也会先拿到 `router` 作为入口。
- 自动安装成功完成后每个项目只跑一次。已装好的技能不重复装；若目标位置已经有同名的、内容不同的 `SKILL.md` 或其他内置文件，不会覆盖，只记录下来并在结果里显示冲突文件。若某项写入失败，该项目不会标记为完成，下次打开或新建该项目的根会话时会重试（已装好的项保持 `unchanged`）。
- 关闭开关只影响以后新项目的自动安装，**不会卸载已经安装的技能**。
- 自动安装只响应 DSH 的根会话（跳过带 `origin` 或 `parentSession` 的子代理／侧会话），并在事件处理里延迟执行，避免拖慢或阻塞会话创建。
- 自动挑选完全基于文件名、依赖和工程标记；不会因为识别为游戏工程就去启动引擎或执行技能脚本。安装的随附脚本只是文件，是否执行由你和后续 Agent 决定。

### 3. 安装与卸载插件本身

当前工作区的 DSH desktop profile 已经使用 `plugin_manager` 的 `install_bundle` 把本目录作为本地链接安装并启用（返回 `application: "applied"`、`warnings: []`）。

在其他 profile 或机器上需要重新安装时：

- 在 DSH 的插件界面选择添加本地插件，目录指向本文件夹；或
- 让持有 `plugin_manager` 工具的 Agent 执行 `install_bundle`，目标为 `agency-skills-plugin` 的绝对路径。

插件安装会持久化到该 profile，并影响其下所有会话。若移动了本目录，需要重新链接/安装。

从 DSH 卸载本插件只会移除插件本身，不会自动清理已经安装到各项目 `.dsh/skills` 的技能；那些技能仍归项目所有，可在面板里卸载或手动删除。

## 推荐是怎么算出来的

推荐完全在本地按**规则 + 证据**打分，不调用模型、不读取代码内容、不上传任何东西：

- 扫描项目根目录的相对路径、文件后缀、常见清单文件（如 `package.json`、`requirements.txt`、`go.mod`、`Cargo.toml`、`project.godot`、`.uproject`、`game.project`、`conf.lua`、`Dockerfile` 等），忽略 `node_modules`、`.git`、构建产物、虚拟环境等目录；上限 8000 个文件、深度 8 层。
- 常见信号与示例：

| 项目线索 | 优先推荐 |
| --- | --- |
| React / Vue / Svelte / Astro、前端源码 | `agency-frontend-developer`、`agency-codebase-onboarding-engineer` 等 |
| Node 后端、Python 后端、数据库、API 测试 | `agency-backend-architect`、`agency-database-optimizer`、`agency-api-tester` 等 |
| Python / RAG / AI / MCP / 数据可视化 | `agency-ai-engineer`、`agency-rag-pipeline-engineer`、`agency-data-engineer` 等 |
| Docker / CI / Kubernetes | `agency-devops-automator`、`agency-sre-site-reliability-engineer` 等 |
| Godot 工程（`project.godot`、`.tscn`、`.gd`） | `router`、`godot-gdscript`、`godot-nodes-scenes`、`agency-godot-gameplay-scripter` 等 |
| Unity 工程（`.unity`、`ProjectSettings/`） | `router`、`unity-csharp-scripting`、`agency-unity-architect`、`unity-physics` 等 |
| Unreal 工程（`.uproject`） | `router`、`unreal-cpp-gameplay`、`unreal-blueprints`、`agency-unreal-systems-engineer` 等 |
| Roblox 工程（`.rbxl` / Rojo） | `router`、`roblox-luau`、`roblox-studio-workflow`、`agency-roblox-systems-scripter` 等 |
| Phaser / PixiJS / three.js | `phaser-core` 或 `pixijs-rendering` 或 `threejs-scene-setup`，以及 `router`、`agency-frontend-developer` 等 |
| Ebitengine / Bevy / Defold / LÖVE / pygame | `router` 与对应的 `ebitengine-game` / `bevy-ecs` / `defold-core` / `love2d-core` / `pygame-core` 等 |
| Blender / GIS / 移动端 / 嵌入式 | 对应的 Blender、GIS、移动端或固件角色 |
| 只有营销或文档文件 | `agency-technical-writer`、内容或增长相关角色 |
| 空项目（没有足够线索） | `agency-product-manager`、`agency-software-architect`、`agency-rapid-prototyper` |

- 只要有真实工程源码，还会加上通识基线：`codebase-onboarding-engineer`（读懂项目）、`code-reviewer`（审查改动）、`senior-developer`（通用实现）。游戏工程同样会保留这条基线，并额外得到 GameDev 引擎技能。
- 面向前 6 条推荐；同分按固定顺序。**这是基于文件名和依赖的启发式，不理解业务语义**。请把推荐当作起点，最终以面板里的理由和技能原文为准。

## 文件写入与安全边界

| 项目 | 位置／行为 |
| --- | --- |
| 技能库数据 | `data/library.json`（两个来源的 `SKILL.md` 原文 + 元数据；GameDev 技能另带 `companions[]` 随附文件）、`data/divisions.json`、`data/aliases.json`、`data/gamedev-aliases.json` |
| 安装位置 | `<项目>/.dsh/skills/<slug>/SKILL.md`，GameDev 技能还会写入 `references/`、`scripts/`、`assets/` 等随附文件；Agency slug 保留 `agency-` 前缀，GameDev slug 保持上游原名 |
| Host 状态 | `$DSH_HOME/agency-skills/state.json`；未设 `DSH_HOME` 时是 `~/.dsh/agency-skills/state.json` |
| 安装原子性 | 每个文件写临时文件后重命名；全部一致为 `unchanged`，任一文件不同则返回 `exists`（包含 `conflicts` 列表）且默认不覆盖 |
| 卸载 | 校验内置库中所有已存在文件（主文件 + 随附文件）的内容；全部一致才删除这些文件，并只移除变空的受管子目录；被修改的内置文件会拒绝整次卸载，用户额外添加的文件保留 |
| slug 校验 | 仅允许小写 ASCII `[a-z0-9-]+` 且必须在内置库中；随附文件路径逐段校验，拒绝 `..`、反斜杠、绝对路径、Windows 保留设备名和重复条目 |
| 链接防护 | 安装和卸载逐级检查 `.dsh`、`skills`、slug 及随附子目录，拒绝 symlink/junction；游戏技能的随附子目录同样受保护 |
| HTTP | `/agency-api` 在 DSH 默认的 owner 鉴权之后；POST 还要 JSON 内容类型、自定义头与同源校验 |
| 隐私 | 扫描与安装在本机完成，不发网络请求、不调用模型 |

自动安装默认只处理当前活动根会话的项目（所以启用插件后当前工作区会立即生效），之后每个新项目的首个根会话再各自初始化。状态 JSON 损坏或形状不合法时，会先备份为 `state.json.corrupt-<时间戳>` 再重置，不影响 DSH 启动。

## 验证状态

已实机确认（0.1.0 时）：

- `install_bundle` 返回 `application: "applied"`、`enabled: true`、`warnings: []`。
- `cordis_inspect` 的 Client `Slots` 中，`sidebar.panellist` 有 `{ registrant: "agency-skills", id: "agency-skills", order: 20, active: true }`，`main` 有 `{ registrant: "agency-skills", key: "agency-skills", active: true }`。
- 启用后当前工作区真的自动安装了 `agency-codebase-onboarding-engineer` 与 `agency-senior-developer`；磁盘上的两份 `SKILL.md`、状态文件与 DSH 技能清单三者一致。
- 另一个新项目曾通过自动安装拿到 `agency-product-manager` 与 `agency-software-architect`，确认事件驱动的初始化路径可用。

0.2.0 合并后的验证：

- `node --test tests/core.test.js tests/host.test.js tests/client.test.js`：**27/27 通过**。覆盖两种来源的技能元数据和 176 个随附文件、12 种游戏引擎的信号识别与推荐、GameDev 随附文件的安装／修复／冲突／卸载、junction 拒绝、状态落盘失败与自动安装重试、HTTP API、搜索和 UI 来源筛选标记。
- 合并库中有 **366** 个唯一技能（283 Agency + 83 GameDev）；其中 GameDev 由 1 个 `router` 和 82 个技能目录组成，共 176 个随附文本文件。
- 语法检查与 JSON 校验见下方命令；完整测试结果以仓库当前运行输出为准。

**未完成的验证**：本环境没有可用的已连接浏览器控制，因此没有真实浏览器截图、控制台检查，也没有肉眼确认浅／深主题、新增来源筛选在 390px 窄屏的实际显示。UI 曾在 0.1.0 做源码级 UX 评审并修复确认的问题；0.2.0 的新增来源筛选、GameDev 徽标与随附文件提示也仅做了源码/静态断言。首次使用请点击侧栏「技能库」确认实际渲染，若有异常可在 DSH 日志或浏览器控制台反馈。

## 开发与维护

```
agency-skills-plugin/
├─ package.json            DSH bundle / client 清单、图标与 locale 导出
├─ cordis.patch.yml        插入 @local/dsh-agency-skills
├─ icon.svg                原创图标
├─ locale/                 英文、中文标题与描述
├─ lib/
│  ├─ core.js              推荐规则、扫描、安装／卸载、状态、设置
│  ├─ index.js             Host API、自动安装、会话监听
│  └─ client.js            动态 Client 面板（window.__ModuleLoader__ + React）
├─ data/
│  ├─ library.json         366 个技能（由两个上游仓库生成，含 GameDev 随附文件）
│  ├─ divisions.json       26 个领域与中文标签
│  ├─ aliases.json         Agency 中文搜索别名
│  └─ gamedev-aliases.json GameDev 中文搜索别名
├─ licenses/               Apache-2.0 全文与 GameDev NOTICE
├─ scripts/build-library.mjs  从两个上游仓库的本地检出重建合并库
├─ tests/                  node:test 测试（无第三方依赖）
└─ THIRD_PARTY_NOTICES.md  两个上游的许可说明
```

需要 Node.js 22+（仅开发、测试和重建数据时使用；运行插件本身不需要额外 npm 安装）。

```powershell
# 测试
cd agency-skills-plugin
node --test tests/core.test.js tests/host.test.js tests/client.test.js

# 语法检查
node --check lib/core.js
node --check lib/index.js
node --check lib/client.js

# 更新上游后重建内置数据（默认读取同级的 ..\agency-agents 与 ..\awesome-gamedev-agent-skills）
node scripts/build-library.mjs ..\agency-agents ..\awesome-gamedev-agent-skills
```

重建脚本会读取 agency-agents 的 `divisions.json`、各领域源 Markdown 与 `integrations/dsh` 的转换产物（283 个），再读取 awesome-gamedev-agent-skills 的 `router/` 与 `skills/<group>/<slug>/`（83 个，保留原始 `SKILL.md` 和全部随附文本文件），校验 slug 不重不漏；`sources[]` 记录各自来源、许可、提交与数量，顶层 `sourceCommit` 保留 Agency 的提交以兼容旧字段。遇到未映射的 GameDev 新目录会主动报错，避免新技能被静默漏掉。

更新上游的方法：

- agency-agents：在 `agency-agents` 中 `git pull`；如有变化先运行 `bash scripts/convert.sh --tool dsh`，再重建并跑测试。
- awesome-gamedev-agent-skills：在 `awesome-gamedev-agent-skills` 中 `git pull`；确认新增的引擎/领域目录已在 `scripts/build-library.mjs` 的 `GAMEDEV_GROUPS` / `GAMEDEV_DIVISIONS` 中映射，再重建并跑测试。

GameDev 上游当前（3.1.0）包含 82 个技能 + 1 个 router；如果上游新增目录、非文本资源或新的许可要求，构建会失败或需要显式更新映射/许可文件，而不是生成一个残缺的库。

### HTTP API（Host 内部使用，全部同源）

| 方法与路径 | 说明 |
| --- | --- |
| `GET /agency-api/health` | 名称、技能数、状态文件路径 |
| `GET /agency-api/library` | 精简技能元数据、来源列表与领域列表 |
| `GET /agency-api/state[?cwd=]` | 当前项目、已安装、信号、推荐、设置 |
| `GET /agency-api/skill?slug=` | 单个技能的完整原文和随附文件路径（不重复返回随附文件内容） |
| `POST /agency-api/install` | `{cwd, slug}` 或 `{cwd, slugs[]}` |
| `POST /agency-api/uninstall` | `{cwd, slug}` |
| `POST /agency-api/settings` | 更新 `autoInstall` / `autoMax` |

POST 需要 `Content-Type: application/json` 与 `x-agency-skills: 1`。所有接口都在 DSH 的路由鉴权之后；未携带有效会话的请求会收到 401 `unauthorized`。

## 数据来源与许可

- Agency 上游：[msitarzewski/agency-agents](https://github.com/msitarzewski/agency-agents)，本次内置数据对应提交 `dca2ec4`，MIT 许可。
- GameDev 上游：[gamedev-skills/awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills)，本次内置数据对应提交 `2edd54a`（3.1.0），Apache-2.0 许可。
- 两个上游的许可证说明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)；GameDev 的完整 Apache-2.0 文本与 NOTICE 见 `licenses/`。
- 插件界面、推荐逻辑、图标和合并构建脚本为本工作区新写；不修改上游仓库。
