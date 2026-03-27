#!/bin/bash
# claw-import.sh - 龙虾记忆快速恢复（Shell 版 MVP）
# 用法：./scripts/claw-import.sh <snapshot.tar.gz> [--force]
# 依赖：tar（macOS/Linux 内置）

set -e

SNAPSHOT="$1"
FORCE="${2:-}"
WORKSPACE="${WORKSPACE:-$PWD}"

echo "🦞 ClawSync · 龙虾记忆快速恢复"
echo ""

if [ -z "$SNAPSHOT" ]; then
  echo "用法: $0 <snapshot.tar.gz> [--force]"
  echo ""
  echo "参数："
  echo "  snapshot.tar.gz  快照文件路径"
  echo "  --force          强制覆盖，不提示确认"
  exit 1
fi

if [ ! -f "$SNAPSHOT" ]; then
  echo "❌ 快照文件不存在：$SNAPSHOT"
  exit 1
fi

# 展示快照信息
echo "快照文件：$SNAPSHOT"
echo "大小：$(du -sh "$SNAPSHOT" | cut -f1)"
echo ""

# 确认
if [ "$FORCE" != "--force" ]; then
  read -p "⚠️  此操作将覆盖现有记忆文件，确认继续？(y/N) " -n 1 -r
  echo ""
  if [[ ! $REPLY =~ ^[Yy]$ ]]; then
    echo "已取消。"
    exit 0
  fi
fi

# 备份现有文件
BACKUP_DIR="$HOME/.workbuddy-backup-$(date +%Y%m%d_%H%M%S)"
echo "正在备份现有文件到 $BACKUP_DIR ..."
mkdir -p "$BACKUP_DIR"
cp -r "$HOME/.workbuddy/" "$BACKUP_DIR/" 2>/dev/null || true
echo "✓ 备份完成"

# 解压快照（保留原始绝对路径）
echo "正在恢复记忆文件..."
tar -xzf "$SNAPSHOT" -C / 2>/dev/null || {
  echo "❌ 恢复失败，正在还原备份..."
  cp -r "$BACKUP_DIR/." "$HOME/.workbuddy/"
  exit 1
}

echo ""
echo "✅ 龙虾记忆恢复完成！"
echo ""
echo "备份位置：$BACKUP_DIR"
echo "重启 WorkBuddy 后即可生效。"
