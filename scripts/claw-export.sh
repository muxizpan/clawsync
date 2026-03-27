#!/bin/bash
# claw-export.sh - 龙虾记忆快速打包（Shell 版 MVP）
# 用法：./scripts/claw-export.sh [输出文件名]
# 依赖：tar（macOS/Linux 内置）

set -e

TIMESTAMP=$(date +%Y%m%d_%H%M%S)
OUTPUT="${1:-claw-snapshot-$TIMESTAMP.tar.gz}"
WORKSPACE="${WORKSPACE:-$PWD}"
MEMORY_DIR="$WORKSPACE/.workbuddy/memory"

echo "🦞 ClawSync · 龙虾记忆快速打包"
echo ""

# 收集要打包的文件
FILES_TO_PACK=()

# 第一层：身份文件
for f in SOUL.md IDENTITY.md USER.md; do
  src="$HOME/.workbuddy/$f"
  if [ -f "$src" ]; then
    FILES_TO_PACK+=("$src")
    echo "  ✓ 身份文件：$f"
  else
    echo "  - 跳过（不存在）：$f"
  fi
done

# 可选：配置文件
for f in settings.json mcp.json; do
  src="$HOME/.workbuddy/$f"
  if [ -f "$src" ]; then
    FILES_TO_PACK+=("$src")
    echo "  ✓ 配置文件：$f"
  fi
done

# 第二层：Skills（SKILL-*.md）
SKILL_FILES=($HOME/.workbuddy/skills/SKILL-*.md)
if [ ${#SKILL_FILES[@]} -gt 0 ] && [ -f "${SKILL_FILES[0]}" ]; then
  for sf in "${SKILL_FILES[@]}"; do
    FILES_TO_PACK+=("$sf")
    echo "  ✓ Skill：$(basename $sf)"
  done
fi

# 第三层：工作区记忆
if [ -f "$MEMORY_DIR/MEMORY.md" ]; then
  FILES_TO_PACK+=("$MEMORY_DIR/MEMORY.md")
  echo "  ✓ 长期记忆：MEMORY.md"
fi

# 每日日志（可选，设置 NO_DAILY=1 跳过）
if [ "${NO_DAILY:-0}" != "1" ]; then
  DAILY_FILES=($MEMORY_DIR/[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9].md)
  if [ ${#DAILY_FILES[@]} -gt 0 ] && [ -f "${DAILY_FILES[0]}" ]; then
    for df in "${DAILY_FILES[@]}"; do
      FILES_TO_PACK+=("$df")
    done
    echo "  ✓ 每日日志：${#DAILY_FILES[@]} 个文件"
  fi
fi

if [ ${#FILES_TO_PACK[@]} -eq 0 ]; then
  echo ""
  echo "❌ 没有找到任何记忆文件，请检查 ~/.workbuddy/ 目录"
  exit 1
fi

echo ""
echo "正在打包..."

# 使用相对路径避免路径问题
tar -czf "$OUTPUT" "${FILES_TO_PACK[@]}" 2>/dev/null || {
  echo "❌ 打包失败"
  exit 1
}

SIZE=$(du -sh "$OUTPUT" | cut -f1)
echo "✅ 快照已保存：$OUTPUT（$SIZE）"
echo ""
echo "恢复命令："
echo "  ./scripts/claw-import.sh $OUTPUT"
echo "  或：clawsync import $OUTPUT"
