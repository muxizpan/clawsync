import { Command } from 'commander';
import chalk from 'chalk';
import ora from 'ora';
import inquirer from 'inquirer';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { extractSnapshot, readManifest, snapSummary } from '../core/snapshot';
import { mergeMarkdown, mergeDailyLogs, diffPreview } from '../core/merge';
import { ensureDir } from '../utils/fs';
import { SNAP_DIRS } from '../utils/constants';

export function registerMergeCommand(program: Command): void {
  program
    .command('merge <snapshotA> <snapshotB>')
    .description('将两个龙虾的记忆智能合并')
    .option('-o, --output <path>', '合并后快照的输出路径')
    .option('--label-a <label>', '龙虾A的标签', '龙虾A')
    .option('--label-b <label>', '龙虾B的标签', '龙虾B')
    .option('--preview', '仅展示合并预览，不输出文件')
    .action(async (snapA: string, snapB: string, opts) => {
      console.log(chalk.cyan('\n🦞 ClawSync · 记忆合并\n'));

      // ── 读取两个快照信息 ──
      const spinner = ora('正在读取快照信息...').start();
      let manifestA, manifestB;
      try {
        [manifestA, manifestB] = await Promise.all([
          readManifest(snapA),
          readManifest(snapB),
        ]);
        spinner.stop();
      } catch (err: unknown) {
        spinner.fail('读取快照失败');
        const message = err instanceof Error ? err.message : String(err);
        console.error(chalk.red(message));
        process.exit(1);
      }

      console.log(chalk.bold(`📦 快照 A（${opts.labelA}）：`));
      console.log(chalk.gray(snapSummary(manifestA)));
      console.log('');
      console.log(chalk.bold(`📦 快照 B（${opts.labelB}）：`));
      console.log(chalk.gray(snapSummary(manifestB)));
      console.log('');

      // ── 解压到临时目录 ──
      const tmpA = path.join(os.tmpdir(), `clawsync-merge-a-${Date.now()}`);
      const tmpB = path.join(os.tmpdir(), `clawsync-merge-b-${Date.now()}`);
      const tmpMerged = path.join(os.tmpdir(), `clawsync-merge-out-${Date.now()}`);
      ensureDir(tmpA);
      ensureDir(tmpB);
      ensureDir(tmpMerged);

      try {
        const extractSpinner = ora('正在解压快照...').start();
        await Promise.all([
          extractSnapshot(snapA, tmpA),
          extractSnapshot(snapB, tmpB),
        ]);
        extractSpinner.succeed('快照解压完成');

        // ── 合并身份文件 ──
        const identityFiles = ['SOUL.md', 'IDENTITY.md', 'USER.md', 'MEMORY.md'];
        const mergeResults: { file: string; merged: string; hasConflict: boolean }[] = [];

        for (const fname of identityFiles) {
          // MEMORY.md 在 memory/ 目录，其他在 identity/
          const subDir = fname === 'MEMORY.md' ? SNAP_DIRS.memory : SNAP_DIRS.identity;
          const pathA = path.join(tmpA, subDir, fname);
          const pathB = path.join(tmpB, subDir, fname);

          const contentA = fs.existsSync(pathA) ? fs.readFileSync(pathA, 'utf-8') : '';
          const contentB = fs.existsSync(pathB) ? fs.readFileSync(pathB, 'utf-8') : '';

          if (!contentA && !contentB) continue;
          if (!contentA) {
            mergeResults.push({ file: fname, merged: contentB, hasConflict: false });
            continue;
          }
          if (!contentB) {
            mergeResults.push({ file: fname, merged: contentA, hasConflict: false });
            continue;
          }

          if (opts.preview) {
            console.log(chalk.bold(`\n📄 ${fname} diff 预览：`));
            console.log(chalk.gray('─'.repeat(60)));
            const preview = diffPreview(contentA, contentB);
            // 简单着色
            for (const line of preview.split('\n')) {
              if (line.startsWith('+ ')) console.log(chalk.green(line));
              else if (line.startsWith('- ')) console.log(chalk.red(line));
              else console.log(chalk.gray(line));
            }
          }

          const { merged, hasConflict } = mergeMarkdown(contentA, contentB, opts.labelA, opts.labelB);
          mergeResults.push({ file: fname, merged, hasConflict });
        }

        if (opts.preview) {
          console.log(chalk.yellow('\n预演完成，未写入任何文件。\n'));
          return;
        }

        // ── 展示合并摘要，确认 ──
        const conflictFiles = mergeResults.filter(r => r.hasConflict).map(r => r.file);
        if (conflictFiles.length > 0) {
          console.log(chalk.yellow(`\n⚠️  以下文件存在合并冲突，已用注释标注来源：`));
          conflictFiles.forEach(f => console.log(chalk.yellow(`   ${f}`)));
          console.log(chalk.gray('   请导入后手动检查 <!-- 来源 --> 注释。'));
        }

        const confirm = await inquirer.prompt([
          {
            type: 'confirm',
            name: 'ok',
            message: '确认生成合并快照？',
            default: true,
          },
        ]);
        if (!confirm.ok) {
          console.log(chalk.gray('\n已取消。\n'));
          return;
        }

        // ── 写出合并结果 ──
        // 以 B 为基础复制所有文件，再用合并结果覆盖身份文件
        copyDirRecursive(tmpB, tmpMerged);

        for (const r of mergeResults) {
          const subDir = r.file === 'MEMORY.md' ? SNAP_DIRS.memory : SNAP_DIRS.identity;
          const destPath = path.join(tmpMerged, subDir, r.file);
          ensureDir(path.dirname(destPath));
          fs.writeFileSync(destPath, r.merged, 'utf-8');
        }

        // 合并每日日志
        const dailyA = path.join(tmpA, SNAP_DIRS.memoryDaily);
        const dailyB = path.join(tmpB, SNAP_DIRS.memoryDaily);
        const dailyOut = path.join(tmpMerged, SNAP_DIRS.memoryDaily);
        ensureDir(dailyOut);
        const mergedDailyLogs = mergeDailyLogs(dailyA, dailyB, opts.labelA, opts.labelB);
        for (const [date, content] of mergedDailyLogs) {
          fs.writeFileSync(path.join(dailyOut, `${date}.md`), content, 'utf-8');
        }

        // 打包合并结果
        // 动态 require snapshot 避免循环依赖
        const { exportSnapshot } = await import('../core/snapshot');
        const outputPath = opts.output || `claw-merged-${Date.now()}.clawsnap`;

        // 直接用 archiver 打包 tmpMerged 目录内容
        const archiver = (await import('archiver')).default;
        const outputStream = fs.createWriteStream(outputPath);
        const archive = archiver('zip', { zlib: { level: 9 } });
        await new Promise<void>((resolve, reject) => {
          outputStream.on('close', resolve);
          archive.on('error', reject);
          archive.pipe(outputStream);
          archive.directory(tmpMerged, false);
          archive.finalize();
        });

        console.log('');
        console.log(chalk.green(`✅ 合并快照已生成：${path.resolve(outputPath)}`));
        console.log(chalk.gray('   使用 `clawsync import` 将合并后的记忆导入到目标龙虾。'));
        console.log('');

        void exportSnapshot; // 避免 unused import 警告

      } finally {
        fs.rmSync(tmpA, { recursive: true, force: true });
        fs.rmSync(tmpB, { recursive: true, force: true });
        fs.rmSync(tmpMerged, { recursive: true, force: true });
      }
    });
}

function copyDirRecursive(src: string, dest: string): void {
  if (!fs.existsSync(src)) return;
  ensureDir(dest);
  for (const item of fs.readdirSync(src)) {
    const srcPath = path.join(src, item);
    const destPath = path.join(dest, item);
    if (fs.statSync(srcPath).isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}
