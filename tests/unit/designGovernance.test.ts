import {execFileSync} from 'node:child_process';
import {cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {afterEach, describe, expect, it} from 'vitest';

const SCRIPT = path.resolve('scripts/design-governance-check.mjs');
const tempDirs: string[] = [];

function createFixtureCopy(): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'mechanix-gov-'));
  tempDirs.push(dir);
  cpSync(path.resolve('index.html'), path.join(dir, 'index.html'));
  cpSync(path.resolve('src'), path.join(dir, 'src'), {recursive: true});
  return dir;
}

function runGovernance(targetRoot?: string): {ok: boolean; output: string} {
  try {
    const out = execFileSync(process.execPath, [SCRIPT, ...(targetRoot ? [targetRoot] : [])], {
      encoding: 'utf8',
      stdio: 'pipe',
    });
    return {ok: true, output: out};
  } catch (err) {
    const error = err as {stdout?: string; stderr?: string};
    return {ok: false, output: `${error.stdout ?? ''}${error.stderr ?? ''}`};
  }
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, {recursive: true, force: true});
  }
});

describe('design-governance-check.mjs', () => {
  it('passes cleanly on the repository', () => {
    const result = runGovernance();
    expect(result.ok, result.output).toBe(true);
  });

  it('rejects global overflow-x masking on html/body', () => {
    const dir = createFixtureCopy();
    const globals = path.join(dir, 'src/styles/globals.css');
    writeFileSync(globals, readFileSync(globals, 'utf8') + '\nhtml { overflow-x: hidden; }\n');
    const result = runGovernance(dir);
    expect(result.ok).toBe(false);
    expect(result.output).toContain('Global overflow masking');
  });

  it('rejects hardcoded visual colors in feature modules', () => {
    const dir = createFixtureCopy();
    const page = path.join(dir, 'src/features/dashboard/DashboardPage.tsx');
    writeFileSync(page, readFileSync(page, 'utf8') + '\nconst badColor = "rgb(255, 0, 0)"; void badColor;\n');
    const result = runGovernance(dir);
    expect(result.ok).toBe(false);
    expect(result.output).toContain('Hardcoded visual color');
  });

  it('rejects changed approved shell dimensions', () => {
    const dir = createFixtureCopy();
    const tokens = path.join(dir, 'src/styles/tokens.css');
    writeFileSync(
      tokens,
      readFileSync(tokens, 'utf8').replace('--sidebar-width: 14.5rem;', '--sidebar-width: 16rem;'),
    );
    const result = runGovernance(dir);
    expect(result.ok).toBe(false);
    expect(result.output).toContain('--sidebar-width');
  });

  it('rejects undefined CSS custom property references', () => {
    const dir = createFixtureCopy();
    const page = path.join(dir, 'src/features/settings/SettingsPage.tsx');
    writeFileSync(
      page,
      readFileSync(page, 'utf8') + '\nconst badVar = "var(--does-not-exist)"; void badVar;\n',
    );
    const result = runGovernance(dir);
    expect(result.ok).toBe(false);
    expect(result.output).toContain('Undefined CSS custom property reference');
  });

  it('rejects operational token overrides inside a theme palette', () => {
    const dir = createFixtureCopy();
    const palette = path.join(dir, 'src/styles/themes/graphite.css');
    writeFileSync(
      palette,
      readFileSync(palette, 'utf8').replace(
        '{',
        '{\n  --status-success: oklch(0.5 0.2 120);',
      ),
    );
    const result = runGovernance(dir);
    expect(result.ok).toBe(false);
    expect(result.output).toContain('Palette overrides operational colors: graphite');
  });

  it('rejects external font CDNs and private docs in public/ or dist/', () => {
    const dir = createFixtureCopy();
    const html = path.join(dir, 'index.html');
    writeFileSync(
      html,
      readFileSync(html, 'utf8').replace('</head>', '<link href="https://fonts.googleapis.com/css2?family=Inter" rel="stylesheet" /></head>'),
    );
    mkdirSync(path.join(dir, 'public/assets/aistudio'), {recursive: true});
    writeFileSync(path.join(dir, 'public/assets/aistudio/OLD.md'), '# old');
    mkdirSync(path.join(dir, 'dist/assets'), {recursive: true});
    writeFileSync(path.join(dir, 'dist/assets/bundle.js'), 'console.log("/dev/design-system")');
    const result = runGovernance(dir);
    expect(result.ok).toBe(false);
    expect(result.output).toContain('External font dependency');
    expect(result.output).toContain('public/assets/aistudio');
    expect(result.output).toContain('Development-only DesignSystemPreview leaked');
  });

  it('rejects missing RTL lang/dir attributes on html', () => {
    const dir = createFixtureCopy();
    const html = path.join(dir, 'index.html');
    writeFileSync(html, readFileSync(html, 'utf8').replace('dir="rtl"', 'dir="ltr"'));
    const result = runGovernance(dir);
    expect(result.ok).toBe(false);
    expect(result.output).toContain('dir="rtl"');
  });
});
