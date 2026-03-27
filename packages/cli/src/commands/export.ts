import { Command } from 'commander';
import chalk from 'chalk';
import ora from 'ora';
import * as path from 'path';
import { exportSnapshot } from '../core/snapshot';
import { ExportOptions } from '../core/types';

export function registerExportCommand(program: Command): void {
  program
    .command('export')
    .description('将当前龙虾的记忆打包为 .clawsnap 快照文件')
    .option('-o, --output <path>', '输出文件路径（默认自动生成带时间戳的文件名）')
    .option('-w, --workspace <path>', '工作区路径（默认为当前目录）')
    .option('--no-daily', '不包含每日日志文件')
    .option('--no-skills', '不包含 Skills 文件')
    .option('--no-config', '不包含配置文件（settings.json / mcp.json）')
    .option('--since <date>', '仅包含此日期之后的日志（格式：YYYY-MM-DD）')
    .action(async (opts) => {
      console.log(chalk.cyan('\n🦞 ClawSync · 记忆导出\n'));

      const options: ExportOptions = {
        output: opts.output,
        workspace: opts.workspace,
        noDaily: !opts.daily,   // commander 的 --no-xxx 会转换为 opts.xxx = false
        noSkills: !opts.skills,
        noConfig: !opts.config,
      };

      if (opts.since) {
        const since = new Date(opts.since);
        if (isNaN(since.getTime())) {
          console.error(chalk.red(`❌ 日期格式无效：${opts.since}，请使用 YYYY-MM-DD`));
          process.exit(1);
        }
        options.since = since;
      }

      const spinner = ora('正在扫描记忆文件...').start();

      try {
        const outputPath = await exportSnapshot(options);
        const absOutput = path.resolve(outputPath);

        spinner.succeed(chalk.green('快照打包完成！'));
        console.log('');
        console.log(chalk.bold('📦 快照文件：') + chalk.cyan(absOutput));
        console.log('');
        console.log(chalk.gray('提示：请妥善保管此快照文件，其中包含个人信息。'));
        console.log(chalk.gray('      使用 `clawsync import` 可将记忆恢复到新龙虾。'));
        console.log('');
      } catch (err: unknown) {
        spinner.fail(chalk.red('打包失败'));
        const message = err instanceof Error ? err.message : String(err);
        console.error(chalk.red(message));
        process.exit(1);
      }
    });
}
