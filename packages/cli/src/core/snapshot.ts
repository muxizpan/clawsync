import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import archiver from 'archiver';
import unzipper from 'unzipper';
import {
  WORKBUDDY_HOME,
  IDENTITY_FILES,
  CONFIG_FILES,
  SKILLS_DIR,
  SNAP_DIRS,
  MANIFEST_FILE,
  CLAWSYNC_VERSION,
} from '../utils/constants';
import {
  fileExists,
  fileHash,
  fileMtime,
  formatSize,
  scanSkillFiles,
  scanDailyFiles,
  filterDailyFilesSince,
  defaultSnapFilename,
  resolveMemoryDir,
  ensureDir,
} from '../utils/fs';
import {
  SnapManifest,
  SnapFileEntry,
  ExportOptions,
  ImportOptions,
  ImportResult,
} from './types';

// ─── Export ──────────────────────────────────────────────────────────────────

export async function exportSnapshot(options: ExportOptions = {}): Promise<string> {
  const outputPath = options.output || defaultSnapFilename();
  const memoryDir = resolveMemoryDir(options.workspace);

  const entries: SnapFileEntry[] = [];

  // ── 第一层：身份文件 ──
  for (const fname of IDENTITY_FILES) {
    const src = path.join(WORKBUDDY_HOME, fname);
    if (fileExists(src)) {
      const stat = fs.statSync(src);
      entries.push({
        snapPath: `${SNAP_DIRS.identity}/${fname}`,
        sourcePath: src,
        hash: fileHash(src),
        mtime: stat.mtime.toISOString(),
        size: stat.size,
      });
    }
  }

  // ── 可选：配置文件 ──
  if (!options.noConfig) {
    for (const fname of CONFIG_FILES) {
      const src = path.join(WORKBUDDY_HOME, fname);
      if (fileExists(src)) {
        const stat = fs.statSync(src);
        entries.push({
          snapPath: `${SNAP_DIRS.config}/${fname}`,
          sourcePath: src,
          hash: fileHash(src),
          mtime: stat.mtime.toISOString(),
          size: stat.size,
        });
      }
    }
  }

  // ── 第二层：Skills ──
  if (!options.noSkills) {
    const skillFiles = scanSkillFiles(SKILLS_DIR);
    for (const src of skillFiles) {
      const stat = fs.statSync(src);
      entries.push({
        snapPath: `${SNAP_DIRS.skills}/${path.basename(src)}`,
        sourcePath: src,
        hash: fileHash(src),
        mtime: stat.mtime.toISOString(),
        size: stat.size,
      });
    }
  }

  // ── 第三层：MEMORY.md ──
  const memoryFile = path.join(memoryDir, 'MEMORY.md');
  if (fileExists(memoryFile)) {
    const stat = fs.statSync(memoryFile);
    entries.push({
      snapPath: `${SNAP_DIRS.memory}/MEMORY.md`,
      sourcePath: memoryFile,
      hash: fileHash(memoryFile),
      mtime: stat.mtime.toISOString(),
      size: stat.size,
    });
  }

  // ── 可选：每日日志 ──
  if (!options.noDaily) {
    let dailyFiles = scanDailyFiles(memoryDir);
    if (options.since) {
      dailyFiles = filterDailyFilesSince(dailyFiles, options.since);
    }
    for (const src of dailyFiles) {
      const stat = fs.statSync(src);
      entries.push({
        snapPath: `${SNAP_DIRS.memoryDaily}/${path.basename(src)}`,
        sourcePath: src,
        hash: fileHash(src),
        mtime: stat.mtime.toISOString(),
        size: stat.size,
      });
    }
  }

  // ── 生成 manifest ──
  const manifest: SnapManifest = {
    version: CLAWSYNC_VERSION,
    createdAt: new Date().toISOString(),
    sourceWorkspace: options.workspace || process.cwd(),
    files: entries,
    includeDaily: !options.noDaily,
    since: options.since?.toISOString(),
  };

  // ── 打包为 ZIP (.clawsnap) ──
  await packToZip(outputPath, entries, manifest);

  return outputPath;
}

async function packToZip(
  outputPath: string,
  entries: SnapFileEntry[],
  manifest: SnapManifest
): Promise<void> {
  return new Promise((resolve, reject) => {
    const output = fs.createWriteStream(outputPath);
    const archive = archiver('zip', { zlib: { level: 9 } });

    output.on('close', resolve);
    archive.on('error', reject);
    archive.pipe(output);

    // 写入 manifest
    archive.append(JSON.stringify(manifest, null, 2), { name: MANIFEST_FILE });

    // 写入各文件
    for (const entry of entries) {
      archive.file(entry.sourcePath, { name: entry.snapPath });
    }

    archive.finalize();
  });
}

// ─── Import ──────────────────────────────────────────────────────────────────

export async function importSnapshot(
  snapPath: string,
  options: ImportOptions
): Promise<ImportResult> {
  const result: ImportResult = { restored: [], skipped: [], conflicts: [], errors: [] };
  const memoryDir = resolveMemoryDir(options.workspace);

  // 解压到临时目录
  const tmpDir = path.join(os.tmpdir(), `clawsync-${Date.now()}`);
  ensureDir(tmpDir);

  try {
    await extractZip(snapPath, tmpDir);

    // 读取 manifest
    const manifestPath = path.join(tmpDir, MANIFEST_FILE);
    if (!fileExists(manifestPath)) {
      throw new Error('快照文件损坏：缺少 manifest.json');
    }
    const manifest: SnapManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));

    // 逐文件恢复
    for (const entry of manifest.files) {
      const srcInTmp = path.join(tmpDir, entry.snapPath);
      const destPath = resolveDestPath(entry.snapPath, memoryDir);

      if (!fileExists(srcInTmp)) {
        result.errors.push(`文件缺失：${entry.snapPath}`);
        continue;
      }

      if (options.dryRun) {
        result.restored.push(destPath);
        continue;
      }

      const destExists = fileExists(destPath);

      if (destExists && options.strategy === 'skip-existing') {
        result.skipped.push(destPath);
        continue;
      }

      if (destExists && options.strategy === 'merge') {
        // merge 策略在 mergeCommand 中处理，这里跳过冲突文件
        result.conflicts.push(destPath);
        continue;
      }

      // overwrite 或目标不存在：直接写入
      ensureDir(path.dirname(destPath));
      fs.copyFileSync(srcInTmp, destPath);
      result.restored.push(destPath);
    }
  } finally {
    // 清理临时目录
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  return result;
}

/**
 * 读取快照的 manifest（不解压全部文件）
 */
export async function readManifest(snapPath: string): Promise<SnapManifest> {
  const tmpDir = path.join(os.tmpdir(), `clawsync-manifest-${Date.now()}`);
  ensureDir(tmpDir);
  try {
    await extractZip(snapPath, tmpDir);
    const manifestPath = path.join(tmpDir, MANIFEST_FILE);
    if (!fileExists(manifestPath)) {
      throw new Error('快照文件损坏：缺少 manifest.json');
    }
    return JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as SnapManifest;
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

/**
 * 将快照解压到指定目录
 */
export async function extractSnapshot(snapPath: string, destDir: string): Promise<void> {
  ensureDir(destDir);
  await extractZip(snapPath, destDir);
}

async function extractZip(zipPath: string, destDir: string): Promise<void> {
  return new Promise((resolve, reject) => {
    fs.createReadStream(zipPath)
      .pipe(unzipper.Extract({ path: destDir }))
      .on('close', resolve)
      .on('error', reject);
  });
}

/**
 * 将快照内相对路径映射为实际目标绝对路径
 */
function resolveDestPath(snapRelPath: string, memoryDir: string): string {
  // identity/ → ~/.workbuddy/
  if (snapRelPath.startsWith(`${SNAP_DIRS.identity}/`)) {
    const fname = snapRelPath.slice(SNAP_DIRS.identity.length + 1);
    return path.join(WORKBUDDY_HOME, fname);
  }
  // config/ → ~/.workbuddy/
  if (snapRelPath.startsWith(`${SNAP_DIRS.config}/`)) {
    const fname = snapRelPath.slice(SNAP_DIRS.config.length + 1);
    return path.join(WORKBUDDY_HOME, fname);
  }
  // skills/ → ~/.workbuddy/skills/
  if (snapRelPath.startsWith(`${SNAP_DIRS.skills}/`)) {
    const fname = snapRelPath.slice(SNAP_DIRS.skills.length + 1);
    return path.join(SKILLS_DIR, fname);
  }
  // memory/daily/ → {workspace}/.workbuddy/memory/
  if (snapRelPath.startsWith(`${SNAP_DIRS.memoryDaily}/`)) {
    const fname = snapRelPath.slice(SNAP_DIRS.memoryDaily.length + 1);
    return path.join(memoryDir, fname);
  }
  // memory/ → {workspace}/.workbuddy/memory/
  if (snapRelPath.startsWith(`${SNAP_DIRS.memory}/`)) {
    const fname = snapRelPath.slice(SNAP_DIRS.memory.length + 1);
    return path.join(memoryDir, fname);
  }
  // fallback
  return path.join(WORKBUDDY_HOME, snapRelPath);
}

/**
 * 获取快照信息摘要（用于展示）
 */
export function snapSummary(manifest: SnapManifest): string {
  const totalSize = manifest.files.reduce((sum, f) => sum + f.size, 0);
  const identityCount = manifest.files.filter(f => f.snapPath.startsWith(SNAP_DIRS.identity)).length;
  const skillsCount = manifest.files.filter(f => f.snapPath.startsWith(SNAP_DIRS.skills)).length;
  const memoryCount = manifest.files.filter(f => f.snapPath.startsWith(SNAP_DIRS.memory)).length;

  return [
    `创建时间：${new Date(manifest.createdAt).toLocaleString('zh-CN')}`,
    `来源工作区：${manifest.sourceWorkspace}`,
    `身份文件：${identityCount} 个`,
    `Skills：${skillsCount} 个`,
    `记忆文件：${memoryCount} 个`,
    `总大小：${formatSize(totalSize)}`,
  ].join('\n');
}
