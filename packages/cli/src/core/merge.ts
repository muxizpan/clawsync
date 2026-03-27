import * as fs from 'fs';
import * as path from 'path';
import { diffLines, Change } from 'diff';

// ─── Markdown 章节级合并 ──────────────────────────────────────────────────────

interface MdSection {
  heading: string;   // 原始标题行（含 #）
  level: number;     // 标题级别 1-6
  content: string;   // 标题之后的内容（不含标题行本身）
}

/**
 * 将 Markdown 解析为章节列表
 */
function parseSections(md: string): MdSection[] {
  const lines = md.split('\n');
  const sections: MdSection[] = [];
  let current: MdSection | null = null;
  const contentLines: string[] = [];

  // frontmatter 处理：跳过 --- 包裹的开头
  let i = 0;
  if (lines[0]?.trim() === '---') {
    i = 1;
    while (i < lines.length && lines[i]?.trim() !== '---') i++;
    i++; // 跳过结束的 ---
  }

  for (; i < lines.length; i++) {
    const line = lines[i];
    const match = line.match(/^(#{1,6})\s+(.+)/);
    if (match) {
      if (current) {
        current.content = contentLines.join('\n').trimEnd();
        sections.push(current);
        contentLines.length = 0;
      }
      current = {
        heading: line,
        level: match[1].length,
        content: '',
      };
    } else {
      if (current) {
        contentLines.push(line);
      }
    }
  }
  if (current) {
    current.content = contentLines.join('\n').trimEnd();
    sections.push(current);
  }
  return sections;
}

/**
 * 提取 Markdown 标题文字（去掉 # 前缀）
 */
function headingText(heading: string): string {
  return heading.replace(/^#{1,6}\s+/, '').trim().toLowerCase();
}

/**
 * 章节级 Markdown 合并
 * - 相同标题：合并内容（去重 + 追加独有行），标注来源
 * - 不同标题：两者都保留
 * - 内容完全相同：只保留一份
 */
export function mergeMarkdown(
  contentA: string,
  contentB: string,
  labelA = '来源A',
  labelB = '来源B'
): { merged: string; hasConflict: boolean } {
  const sectionsA = parseSections(contentA);
  const sectionsB = parseSections(contentB);

  const sectionsAMap = new Map<string, MdSection>();
  for (const s of sectionsA) sectionsAMap.set(headingText(s.heading), s);

  const sectionsBMap = new Map<string, MdSection>();
  for (const s of sectionsB) sectionsBMap.set(headingText(s.heading), s);

  const result: string[] = [];
  let hasConflict = false;

  // 处理 A 中的所有章节
  for (const [key, secA] of sectionsAMap) {
    result.push(secA.heading);
    const secB = sectionsBMap.get(key);
    if (!secB) {
      // B 中没有这个章节，直接保留 A 的
      result.push(secA.content);
    } else {
      // 两者都有，合并内容
      const { merged, conflict } = mergeSectionContent(secA.content, secB.content, labelA, labelB);
      result.push(merged);
      if (conflict) hasConflict = true;
    }
    result.push('');
  }

  // 追加 B 中独有的章节
  for (const [key, secB] of sectionsBMap) {
    if (!sectionsAMap.has(key)) {
      result.push(secB.heading);
      result.push(secB.content);
      result.push('');
    }
  }

  return { merged: result.join('\n').trimEnd() + '\n', hasConflict };
}

/**
 * 合并两个章节的内容（行级）
 */
function mergeSectionContent(
  contentA: string,
  contentB: string,
  labelA: string,
  labelB: string
): { merged: string; conflict: boolean } {
  if (contentA.trim() === contentB.trim()) {
    return { merged: contentA, conflict: false };
  }

  const linesA = new Set(contentA.split('\n').map(l => l.trim()).filter(Boolean));
  const linesB = new Set(contentB.split('\n').map(l => l.trim()).filter(Boolean));

  // 共有行 + A 独有行 + B 独有行
  const commonLines: string[] = [];
  const onlyInA: string[] = [];
  const onlyInB: string[] = [];

  for (const line of linesA) {
    if (linesB.has(line)) commonLines.push(line);
    else onlyInA.push(line);
  }
  for (const line of linesB) {
    if (!linesA.has(line)) onlyInB.push(line);
  }

  const parts: string[] = [];
  if (commonLines.length > 0) parts.push(...commonLines);
  if (onlyInA.length > 0) parts.push(...onlyInA.map(l => `${l} <!-- ${labelA} -->`));
  if (onlyInB.length > 0) parts.push(...onlyInB.map(l => `${l} <!-- ${labelB} -->`));

  return {
    merged: parts.join('\n'),
    conflict: onlyInA.length > 0 || onlyInB.length > 0,
  };
}

// ─── 日志文件时间线合并 ───────────────────────────────────────────────────────

/**
 * 按日期合并两个每日日志目录
 * 返回合并后的文件 Map<日期字符串, 内容>
 */
export function mergeDailyLogs(
  dirA: string,
  dirB: string,
  labelA = '龙虾A',
  labelB = '龙虾B'
): Map<string, string> {
  const result = new Map<string, string>();

  const readDir = (dir: string): Map<string, string> => {
    const map = new Map<string, string>();
    if (!fs.existsSync(dir)) return map;
    for (const f of fs.readdirSync(dir)) {
      if (/^\d{4}-\d{2}-\d{2}\.md$/.test(f)) {
        map.set(f.replace('.md', ''), fs.readFileSync(path.join(dir, f), 'utf-8'));
      }
    }
    return map;
  };

  const logsA = readDir(dirA);
  const logsB = readDir(dirB);

  // 合并所有日期
  const allDates = new Set([...logsA.keys(), ...logsB.keys()]);
  for (const date of [...allDates].sort()) {
    const a = logsA.get(date);
    const b = logsB.get(date);
    if (a && !b) {
      result.set(date, a);
    } else if (!a && b) {
      result.set(date, b);
    } else if (a && b) {
      // 同一天都有记录，合并
      if (a.trim() === b.trim()) {
        result.set(date, a);
      } else {
        const merged = mergeSameDayLogs(a, b, labelA, labelB);
        result.set(date, merged);
      }
    }
  }
  return result;
}

function mergeSameDayLogs(contentA: string, contentB: string, labelA: string, labelB: string): string {
  // 简单策略：用 diff 找出 B 中独有的行，追加到末尾
  const changes: Change[] = diffLines(contentA, contentB);
  const onlyInB: string[] = [];
  for (const change of changes) {
    if (change.added) {
      onlyInB.push(change.value.trimEnd());
    }
  }
  if (onlyInB.length === 0) return contentA;
  return `${contentA.trimEnd()}\n\n<!-- 以下来自 ${labelB} -->\n${onlyInB.join('\n')}\n`;
}

// ─── Diff 预览 ───────────────────────────────────────────────────────────────

/**
 * 生成两个文本的彩色 diff 预览（纯文本版）
 */
export function diffPreview(contentA: string, contentB: string): string {
  const changes = diffLines(contentA, contentB);
  const lines: string[] = [];
  for (const change of changes) {
    const prefix = change.added ? '+ ' : change.removed ? '- ' : '  ';
    for (const line of change.value.split('\n')) {
      if (line !== '') lines.push(`${prefix}${line}`);
    }
  }
  return lines.join('\n');
}
