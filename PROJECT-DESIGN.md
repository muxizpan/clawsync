# ClawSync · 龙虾记忆迁移与合并工具

> 设计时间：2026-03-27
> 状态：规划阶段

---

## 一、背景与动机

WorkBuddy（代号"龙虾"）的核心身份和记忆，分散在一组 Markdown 文件中。每次在新设备、新工作区或新 WorkBuddy 实例（龙虾）中使用时，都需要手动重建这些文件，非常耗时且容易遗漏。

**核心痛点：**
1. 新龙虾初始化慢，需要手动复制/填写 SOUL.md / IDENTITY.md / USER.md / MEMORY.md 等身份文件
2. 工作区记忆（.workbuddy/memory/）分散，跨设备同步困难
3. 两个不同龙虾实例拥有不同的积累经验，没有办法合并

**目标产品：ClawSync** —— 一个让龙虾记忆可以快速迁移和智能合并的 CLI/GUI 工具。

---

## 二、龙虾记忆文件体系（现状分析）

WorkBuddy 的记忆由三层组成：

### 第一层：全局身份文件（~/.workbuddy/）

| 文件 | 作用 | 迁移优先级 |
|------|------|------------|
| `SOUL.md` | AI 的价值观、行为准则、人格底色 | ⭐⭐⭐ 必须迁移 |
| `IDENTITY.md` | AI 的名字、性格、Emoji 签名 | ⭐⭐⭐ 必须迁移 |
| `USER.md` | 用户画像（姓名、城市、偏好） | ⭐⭐⭐ 必须迁移 |
| `settings.json` | 工具配置 | ⭐⭐ 可选迁移 |
| `mcp.json` | MCP 服务器配置 | ⭐⭐ 可选迁移 |

### 第二层：全局 Skills（~/.workbuddy/skills/）

| 内容 | 作用 | 迁移优先级 |
|------|------|------------|
| `SKILL-*.md` 文件 | 角色定义（如公司各岗位的 Skill） | ⭐⭐⭐ 必须迁移 |
| skills 子目录 | 第三方或内置 Skills | ⭐⭐ 按需迁移 |

### 第三层：工作区记忆（{workspace}/.workbuddy/memory/）

| 文件 | 作用 | 迁移优先级 |
|------|------|------------|
| `MEMORY.md` | 长期记忆精华（用户偏好、项目约定） | ⭐⭐⭐ 必须迁移 |
| `YYYY-MM-DD.md` | 每日工作日志（append-only） | ⭐⭐ 可按时间范围选择 |

---

## 三、核心功能设计

### 功能 A：记忆快照（Export）

将一个龙虾的所有记忆打包成一个 `.clawsnap` 文件（本质是带结构的 ZIP 包）。

**快照内容清单：**
```
snapshot.clawsnap (ZIP)
├── manifest.json          # 快照元信息（来源龙虾ID、时间、版本）
├── identity/              # 第一层：身份文件
│   ├── SOUL.md
│   ├── IDENTITY.md
│   └── USER.md
├── skills/                # 第二层：Skills
│   ├── SKILL-*.md
│   └── [已安装 skills 目录]/
├── memory/                # 第三层：工作区记忆
│   ├── MEMORY.md
│   └── daily/             # 可选：日志文件
│       ├── 2026-03-25.md
│       └── ...
└── config/                # 可选：配置文件
    ├── settings.json
    └── mcp.json
```

**CLI 命令：**
```bash
clawsync export --output ~/my-claw.clawsnap
clawsync export --no-daily --output ~/my-claw-lite.clawsnap  # 不含日志
clawsync export --since 2026-01-01 --output ~/my-claw.clawsnap  # 仅指定日期后的日志
```

### 功能 B：记忆恢复（Import）

将 `.clawsnap` 文件恢复到新龙虾中，完成快速初始化。

**恢复策略：**
- `overwrite`：直接覆盖（新龙虾初始化推荐）
- `skip-existing`：跳过已存在的文件（保守模式）
- `merge`：智能合并（见功能 C）

**CLI 命令：**
```bash
clawsync import my-claw.clawsnap                     # 交互式选择策略
clawsync import my-claw.clawsnap --strategy overwrite  # 直接覆盖
clawsync import my-claw.clawsnap --workspace ~/Documents/NewProject  # 导入到指定工作区
```

### 功能 C：记忆合并（Merge）⭐ 核心创新功能

将两个龙虾的记忆智能合并，是最有挑战性也最有价值的功能。

**合并策略分层设计：**

#### C1. 结构化文件合并（MEMORY.md / USER.md / IDENTITY.md）

这些文件有固定的 Markdown 结构，可以进行结构化 Diff + 智能合并：

```
策略：Section-level Merge（章节级合并）
1. 解析两个文件的 Markdown 章节结构
2. 相同章节标题 → 内容 Diff，保留更新/更完整的版本
3. 不同章节标题 → 两者都保留，追加到合并文件
4. 冲突章节 → 标记为 [CONFLICT] 由用户手动解决
```

**示例：MEMORY.md 合并**
```markdown
# 龙虾A的MEMORY.md
## 用户偏好
- 偏好中文回复
- 不喜欢bullet points

# 龙虾B的MEMORY.md
## 用户偏好
- 偏好中文回复
- 喜欢简洁有力的风格
## 项目约定
- 所有代码注释用中文

# 合并结果
## 用户偏好
- 偏好中文回复
- 不喜欢bullet points（来自龙虾A）
- 喜欢简洁有力的风格（来自龙虾B）
## 项目约定
- 所有代码注释用中文（来自龙虾B）
```

#### C2. 日志文件合并（YYYY-MM-DD.md）

按日期去重合并，同一天的日志按时间戳 append：

```
策略：Date-based Dedup Merge
1. 扫描两个龙虾的 daily 文件夹
2. 日期不重叠 → 直接合并到时间线
3. 日期重叠 → 内容 Diff，追加不重复的记录，标注来源
```

#### C3. Skills 合并

```
策略：以较新版本为主，冲突提示用户选择
1. 相同文件名 → 对比修改时间，保留较新版本，或展示 diff 让用户选
2. 不同文件名 → 两者都保留
```

#### C4. SOUL.md 合并（最复杂）

SOUL.md 是 AI 的灵魂，不能简单做文本合并，需要 AI 辅助理解语义：

```
策略：AI-assisted Semantic Merge（AI 辅助语义合并）
1. 将两个 SOUL.md 发送给 LLM
2. LLM 识别：重复内容、互补内容、矛盾内容
3. 生成合并草稿，高亮冲突点
4. 用户审核并最终确认
```

**CLI 命令：**
```bash
clawsync merge claw-a.clawsnap claw-b.clawsnap --output merged.clawsnap
clawsync merge claw-a.clawsnap claw-b.clawsnap --interactive  # 逐项确认模式
```

---

## 四、系统架构设计

```
ClawSync
├── Core Engine
│   ├── Snapshot Manager    # 快照打包/解包
│   ├── File Analyzer       # 分析文件类型与结构
│   ├── Merge Engine        # 合并核心逻辑
│   │   ├── Structured Merger   # Markdown 结构化合并
│   │   ├── Daily Log Merger    # 日志时间线合并
│   │   ├── Skills Merger       # Skills 版本合并
│   │   └── AI Semantic Merger  # AI 辅助语义合并（可选）
│   └── Conflict Resolver   # 冲突交互解决
│
├── CLI Interface           # 命令行工具（主要交互方式）
│   ├── clawsync export
│   ├── clawsync import
│   └── clawsync merge
│
├── GUI Interface（可选）   # 可视化合并界面
│   └── Web UI（基于 Electron 或浏览器）
│
└── WorkBuddy Skill（可选）# 在 WorkBuddy 内直接使用
    └── SKILL-clawsync.md
```

### 技术选型推荐

| 模块 | 推荐技术 | 理由 |
|------|----------|------|
| CLI 工具 | Node.js / Python | 跨平台，文件操作便捷 |
| Markdown 解析 | `marked` / `remark` (JS) 或 `mistune` (Python) | 结构化解析 MD 章节 |
| 文本 Diff | `diff` 库 / Myers diff 算法 | 精确 diff |
| ZIP 打包 | `archiver` (JS) / `zipfile` (Python) | 生成 .clawsnap |
| AI 语义合并 | LLM API（OpenAI / Claude / 本地模型） | SOUL.md 智能合并 |
| GUI（可选） | Electron / Tauri | 桌面 App 体验 |

**推荐技术栈：TypeScript + Node.js（与 WorkBuddy 生态一致）**

---

## 五、数据流设计

### 导出流程

```
用户执行 clawsync export
    ↓
扫描 ~/.workbuddy/ (身份文件 + Skills)
扫描 {workspace}/.workbuddy/memory/ (记忆文件)
    ↓
生成 manifest.json（记录文件列表、哈希、时间戳）
    ↓
打包为 .clawsnap (ZIP)
    ↓
输出到用户指定路径
```

### 导入流程

```
用户执行 clawsync import xxx.clawsnap
    ↓
解析 manifest.json，展示快照信息
（来源、时间、文件数量、大小）
    ↓
用户选择恢复策略（overwrite / skip / merge）
    ↓
逐层恢复：身份文件 → Skills → 记忆文件 → 配置
    ↓
输出恢复报告（成功 N 个，跳过 M 个，冲突 K 个）
```

### 合并流程

```
用户执行 clawsync merge a.clawsnap b.clawsnap
    ↓
分别解包两个快照
    ↓
逐文件分析（按文件类型选择合并策略）
    ↓
生成合并预览（diff 视图）
    ↓
用户确认/修改冲突项
    ↓
生成 merged.clawsnap
    ↓
可选：直接 import 到当前龙虾
```

---

## 六、开发阶段规划

### Phase 1：MVP（1-2 周）
**目标：跑通最核心的迁移场景**

- [ ] 实现 `clawsync export`：打包身份文件 + MEMORY.md
- [ ] 实现 `clawsync import --strategy overwrite`：一键恢复到新龙虾
- [ ] 基础 CLI 框架（命令解析、进度输出）

**验收标准：** 能在 5 分钟内完成一个新龙虾的身份初始化

### Phase 2：完整迁移（2-3 周）
**目标：完善迁移功能，加入日志和 Skills**

- [ ] 支持 Skills 迁移（全量/选择性）
- [ ] 支持日志文件迁移（时间范围过滤）
- [ ] 实现 `clawsync import --strategy skip-existing`
- [ ] manifest.json 支持文件哈希校验
- [ ] 迁移报告输出

### Phase 3：记忆合并（3-4 周）
**目标：实现核心创新功能——双龙虾记忆合并**

- [ ] 实现 Markdown 章节级结构化合并
- [ ] 实现日志文件时间线合并
- [ ] 实现 Skills 版本合并（基于修改时间）
- [ ] 冲突交互解决界面（CLI 版）
- [ ] SOUL.md AI 辅助语义合并（可选，需要 LLM API）

### Phase 4：体验打磨（可选）
- [ ] 打包为 WorkBuddy Skill（在龙虾内直接使用）
- [ ] GUI 界面（可视化 diff）
- [ ] 自动定时快照（每日自动备份）
- [ ] 云存储支持（iCloud / Dropbox / Git）

---

## 七、快速启动方案（最简 MVP）

如果想最快验证核心价值，可以先写一个简单的 Shell 脚本：

```bash
#!/bin/bash
# claw-export.sh - 龙虾记忆快速打包

TIMESTAMP=$(date +%Y%m%d_%H%M%S)
OUTPUT="claw-snapshot-$TIMESTAMP.tar.gz"

tar -czf $OUTPUT \
  ~/.workbuddy/SOUL.md \
  ~/.workbuddy/IDENTITY.md \
  ~/.workbuddy/USER.md \
  ~/.workbuddy/skills/SKILL-*.md \
  ~/.workbuddy/mcp.json \
  ~/.workbuddy/settings.json \
  "$PWD/.workbuddy/memory/MEMORY.md" \
  "$PWD/.workbuddy/memory/"*.md \
  2>/dev/null

echo "✅ 快照已保存：$OUTPUT"
```

```bash
#!/bin/bash
# claw-import.sh - 龙虾记忆快速恢复

SNAPSHOT=$1
if [ -z "$SNAPSHOT" ]; then
  echo "用法: ./claw-import.sh <snapshot.tar.gz>"
  exit 1
fi

tar -xzf $SNAPSHOT -C /
echo "✅ 记忆已恢复，新龙虾初始化完成！"
```

---

## 八、衍生扩展想法

1. **龙虾记忆版本控制**：用 Git 管理记忆文件，每次 WorkBuddy 更新记忆时自动 commit，支持回滚到历史状态

2. **多龙虾协同网络**：不同工作区的龙虾定期同步 MEMORY.md，形成跨项目的知识共享

3. **记忆健康评分**：分析 MEMORY.md 和日志的质量，评估龙虾的"成熟度"，给出优化建议

4. **记忆导出为 System Prompt**：将记忆文件转化为适合直接粘贴到其他 AI 工具（ChatGPT、Claude.ai）的 System Prompt 格式，实现跨平台龙虾迁移

5. **WorkBuddy 官方集成**：将 ClawSync 打包为 WorkBuddy 的官方插件，`/export-memory` 和 `/import-memory` 作为内置命令

---

## 九、关键风险与注意事项

| 风险 | 影响 | 缓解方案 |
|------|------|----------|
| 导入覆盖了用户不希望覆盖的文件 | 高 | 默认 skip-existing 策略；导入前展示预览；自动备份原文件 |
| SOUL.md 合并结果不符合预期 | 中 | 合并前备份原文件；AI 合并结果需用户确认；支持撤销 |
| 日志文件过大，快照体积膨胀 | 低 | 默认不打包日志；支持时间范围过滤；支持压缩级别配置 |
| 跨平台路径不兼容（Windows/Mac/Linux）| 中 | 快照内使用相对路径；import 时按平台适配绝对路径 |

---

## 十、项目目录建议

```
claw-memory-transfer/         ← 推荐项目根目录名
├── PROJECT-DESIGN.md         ← 本文件
├── packages/
│   ├── cli/                  # CLI 工具
│   │   ├── src/
│   │   │   ├── commands/     # export / import / merge
│   │   │   ├── core/         # 核心引擎
│   │   │   └── utils/        # 工具函数
│   │   └── package.json
│   └── skill/                # WorkBuddy Skill 版本（可选）
│       └── SKILL-clawsync.md
├── scripts/                  # 快速验证用的 Shell 脚本
│   ├── claw-export.sh
│   └── claw-import.sh
└── README.md
```

---

*ClawSync —— 让每只龙虾都能继承最好的记忆。*
