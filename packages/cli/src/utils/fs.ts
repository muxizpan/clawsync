import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';

/**
 * 检查文件是否存在
 */
export function fileExists(filePath: string): boolean {
  return fs.existsSync(filePath);
}

/**
 * 确保目录存在（递归创建）
 */
export function ensureDir(dirPath: string): void {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

/**
 * 读取文件内容，不存在则返回 null
 */
export function readFileSafe(filePath: string): string | null {
  try {
    return fs.readFileSync(filePath, 'utf-8');
  } catch {
    return null;
  }
}

/**
 * 计算文件的 MD5 哈希
 */
export function fileHash(filePath: string): string {
  try {
    const content = fs.readFileSync(filePath);
    return crypto.createHash('md5').update(content).digest('hex');
  } catch {
    return '';
  }
}

/**
 * 格式化文件大小显示
 */
export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/**
 * 获取文件修改时间（ISO 字符串）
 */
export function fileMtime(filePath: string): string {
  try {
    return fs.statSync(filePath).mtime.toISOString();
  } catch {
    return new Date(0).toISOString();
  }
}

/**
 * 扫描目录下所有 SKILL-*.md 文件（直接子文件）
 */
export function scanSkillFiles(skillsDir: string): string[] {
  if (!fs.existsSync(skillsDir)) return [];
  return fs.readdirSync(skillsDir)
    .filter(f => f.startsWith('SKILL-') && f.endsWith('.md'))
    .map(f => path.join(skillsDir, f));
}

/**
 * 扫描目录下所有 YYYY-MM-DD.md 格式的日志文件
 */
export function scanDailyFiles(memoryDir: string): string[] {
  if (!fs.existsSync(memoryDir)) return [];
  return fs.readdirSync(memoryDir)
    .filter(f => /^\d{4}-\d{2}-\d{2}\.md$/.test(f))
    .sort()
    .map(f => path.join(memoryDir, f));
}

/**
 * 过滤指定日期之后的日志文件
 */
export function filterDailyFilesSince(files: string[], since: Date): string[] {
  return files.filter(f => {
    const basename = path.basename(f, '.md');
    const fileDate = new Date(basename);
    return !isNaN(fileDate.getTime()) && fileDate >= since;
  });
}

/**
 * 生成带时间戳的默认快照文件名
 */
export function defaultSnapFilename(): string {
  const now = new Date();
  const ts = now.toISOString().replace(/[:.]/g, '-').slice(0, 19);
  return `claw-snapshot-${ts}.clawsnap`;
}

/**
 * 解析工作区记忆目录路径（支持自定义）
 */
export function resolveMemoryDir(workspace?: string): string {
  const ws = workspace || process.cwd();
  return path.join(ws, '.workbuddy', 'memory');
}
