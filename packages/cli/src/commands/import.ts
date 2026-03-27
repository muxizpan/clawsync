import { Command } from 'commander';
import chalk from 'chalk';
import ora from 'ora';
import inquirer from 'inquirer';
import { importSnapshot, readManifest, snapSummary } from '../core/snapshot';
import { ImportOptions, ImportStrategy } from '../core/types';

export function registerImportCommand(program: Command): void {
  program
    .command('import <snapshot>')
    .description('将 .clawsnap 快照恢复到当前龙虾')
    .option(
      '-s, --strategy <strategy>',
      '恢复策略：overwrite（覆盖）/ skip-existing（跳过已有）/ merge（合并）',
    )
    .option('-w, --workspace <path>', '工作区路径（默认为当前目录）')
    .option('--dry-run', '预演模式：展示将要恢复的文件，不实际写入')
    .action(async (snapshot: string, opts) => {
      console.log(chalk.cyan('\n🦞 ClawSync · 记忆导入\n'));

      // ── 读取 manifest 并展示快照信息 ──
      const spinner = ora('正在读取快照信息...').start();
      let manifest;
      try {
        manifest = await readManifest(snapshot);
        spinner.stop();
      } catch (err: unknown) {
        spinner.fail(chalk.red('读取快照失败'));
        const message = err instanceof Error ? err.message : String(err);
        console.error(chalk.red(message));
        process.exit(1);
      }

      console.log(chalk.bold('📦 快照信息：'));
      console.log(chalk.gray(snapSummary(manifest)));
      console.log('');

      // ── 选择恢复策略 ──
      let strategy: ImportStrategy = opts.strategy as ImportStrategy;
      if (!strategy || !['overwrite', 'skip-existing', 'merge'].includes(strategy)) {
        const answer = await inquirer.prompt([
          {
            type: 'list',
            name: 'strategy',
            message: '请选择恢复策略：',
            choices: [
              { name: '覆盖（overwrite）  - 推荐用于全新龙虾初始化', value: 'overwrite' },
              { name: '跳过已有（skip-existing）- 安全模式，不覆盖现有文件', value: 'skip-existing' },
            ],
          },
        ]);
        strategy = answer.strategy;
      }

      if (opts.dryRun) {
        console.log(chalk.yellow('\n⚠️  预演模式（dry-run），不会实际写入任何文件\n'));
      } else {
        // 二次确认
        const confirm = await inquirer.prompt([
          {
            type: 'confirm',
            name: 'ok',
            message: chalk.yellow(`确认使用「${strategy}」策略恢复记忆？`),
            default: false,
          },
        ]);
        if (!confirm.ok) {
          console.log(chalk.gray('\n已取消。\n'));
          return;
        }
      }

      // ── 执行导入 ──
      const importOptions: ImportOptions = {
        strategy,
        workspace: opts.workspace,
        dryRun: opts.dryRun,
      };

      const importSpinner = ora('正在恢复记忆文件...').start();
      try {
        const result = await importSnapshot(snapshot, importOptions);
        importSpinner.stop();

        console.log('');
        if (result.restored.length > 0) {
          console.log(chalk.green(`✅ 已恢复 ${result.restored.length} 个文件：`));
          result.restored.forEach(f => console.log(chalk.gray(`   ${f}`)));
        }
        if (result.skipped.length > 0) {
          console.log(chalk.yellow(`\n⏭️  已跳过 ${result.skipped.length} 个文件（已存在）：`));
          result.skipped.forEach(f => console.log(chalk.gray(`   ${f}`)));
        }
        if (result.conflicts.length > 0) {
          console.log(chalk.magenta(`\n⚠️  ${result.conflicts.length} 个冲突文件，需手动处理：`));
          result.conflicts.forEach(f => console.log(chalk.gray(`   ${f}`)));
        }
        if (result.errors.length > 0) {
          console.log(chalk.red(`\n❌ ${result.errors.length} 个错误：`));
          result.errors.forEach(f => console.log(chalk.red(`   ${f}`)));
        }

        console.log('');
        if (!opts.dryRun && result.restored.length > 0) {
          console.log(chalk.green('🦞 龙虾记忆恢复完成！重启 WorkBuddy 后即可生效。'));
        }
        console.log('');
      } catch (err: unknown) {
        importSpinner.fail(chalk.red('恢复失败'));
        const message = err instanceof Error ? err.message : String(err);
        console.error(chalk.red(message));
        process.exit(1);
      }
    });
}
