import fs from 'fs';
import path from 'path';

const args = process.argv.slice(2);
let mode = 'all';
let targetArg = null;
for (const arg of args) {
  if (arg.startsWith('--mode=')) {
    mode = arg.slice('--mode='.length);
  } else if (!arg.startsWith('-')) {
    targetArg = arg;
  }
}
if (mode !== 'all' && mode !== 'source' && mode !== 'dist') {
  console.error(`Invalid --mode value: ${mode}. Expected "source", "dist", or "all".`);
  process.exit(1);
}
const root = targetArg ? path.resolve(targetArg) : process.cwd();
const runSourceChecks = mode === 'all' || mode === 'source';
const runDistChecks = mode === 'all' || mode === 'dist';
const errors = [];

function exists(rel) {
  return fs.existsSync(path.join(root, rel));
}

function read(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

function stripCssComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, '');
}

function css(file) {
  return stripCssComments(read(file));
}

function listFiles(relDir, predicate) {
  const fullDir = path.join(root, relDir);
  if (!fs.existsSync(fullDir)) return [];
  const results = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else {
        const rel = path.normalize(path.relative(root, full));
        if (predicate(rel)) results.push(rel);
      }
    }
  }
  walk(fullDir);
  return results.sort();
}

function parseCssBlocks(source) {
  const blocks = [];
  let depth = 0;
  let selectorStart = 0;
  let bodyStart = -1;
  let currentSelector = '';

  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (ch === '{') {
      if (depth === 0) {
        currentSelector = source.slice(selectorStart, i).trim();
        bodyStart = i + 1;
      }
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0 && bodyStart >= 0) {
        const body = source.slice(bodyStart, i);
        if (currentSelector.startsWith('@media') || currentSelector.startsWith('@supports')) {
          blocks.push(...parseCssBlocks(body).map(inner => ({
            selector: `${currentSelector} > ${inner.selector}`,
            body: inner.body,
          })));
        } else {
          blocks.push({selector: currentSelector, body});
        }
        selectorStart = i + 1;
        bodyStart = -1;
      }
    }
  }
  return blocks;
}

if (runSourceChecks) {
const styles = listFiles('src/styles', file => file.endsWith('.css'));
if (styles.length === 0) {
  errors.push('Missing stylesheet directory src/styles');
}

// 1. RTL document root contract
if (exists('index.html')) {
  const html = read('index.html');
  if (!/<html[^>]*\bdir=["']rtl["'][^>]*>/i.test(html) || !/<html[^>]*\blang=["']he["'][^>]*>/i.test(html)) {
    errors.push('index.html must declare lang="he" and dir="rtl" on <html>');
  }
}

// 2. No global overflow masking on root document containers
for (const file of styles) {
  for (const {selector, body} of parseCssBlocks(css(file))) {
    const rawSelector = selector.includes('>') ? selector.split('>').pop().trim() : selector;
    if (
      rawSelector.split(',').some(sel => /^(html|body|:root|#root)$/i.test(sel.trim())) &&
      /(?:^|;)\s*overflow(?:-x|-inline)?\s*:\s*(?:clip|hidden)\b/i.test(body)
    ) {
      errors.push('Global overflow masking in ' + file);
    }
  }
}

// 3. No external font CDN dependencies in HTML, CSS, or TS/TSX source
const fontScanFiles = [
  ...(exists('index.html') ? ['index.html'] : []),
  ...styles,
  ...listFiles('src', file => /\.(ts|tsx)$/.test(file)),
];
const externalFontPattern = /(?:fonts\.(?:googleapis|gstatic)\.com|use\.typekit\.net|fonts\.bunny\.net)/i;
for (const file of fontScanFiles) {
  if (externalFontPattern.test(read(file))) {
    errors.push('External font dependency in ' + file);
  }
}

// 4. Approved shell dimensions, spacing, radii, icons, motion & typography tokens
const tokenExpectations = {
  'font-sans': [/Heebo Variable/],
  'font-mono': [/JetBrains Mono Variable/],
  'font-wordmark': [/Play/],
  'space-1': ['0.25rem'],
  'space-2': ['0.5rem'],
  'space-3': ['0.75rem'],
  'space-4': ['1rem'],
  'space-5': ['1.25rem'],
  'space-6': ['1.5rem'],
  'space-8': ['2rem'],
  'space-12': ['3rem'],
  'sidebar-width': ['15.5rem'],
  'sidebar-width-collapsed': ['4rem'],
  'header-height': ['4rem', '3.5rem'],
  'bottom-nav-height': ['4rem'],
  'mobile-drawer-max': ['20rem'],
  'search-max-w': ['35rem'],
  'avatar-size': ['2.125rem', '2rem'],
  'page-padding': ['1.5rem', '1rem'],
  'card-padding': ['1.25rem', '1rem', '1.5rem', '1rem'],
  'card-gap': ['1rem', '0.875rem', '1.5rem', '0.75rem'],
  'max-w-dashboard': ['100rem'],
  'radius-btn-sm': ['0.5rem'],
  'radius-btn': ['0.5rem'],
  'radius-input': ['0.625rem', '0.75rem'],
  'radius-card': ['0.75rem'],
  'radius-dialog': ['1rem'],
  'icon-inline': ['0.875rem'],
  'icon-sm': ['1rem'],
  'icon-btn': ['1.125rem'],
  'icon-nav': ['1.25rem'],
  'icon-header': ['1.25rem'],
  'icon-mobile-nav': ['1.375rem'],
  'icon-quick': ['1.5rem'],
  'icon-empty': ['2.5rem'],
  'duration-fast': ['140ms'],
  'duration-default': ['220ms'],
  'duration-slow': ['240ms'],
};

if (exists('src/styles/tokens.css')) {
  const tokens = css('src/styles/tokens.css');
  for (const [key, expected] of Object.entries(tokenExpectations)) {
    const actual = [...tokens.matchAll(new RegExp('--' + key + '\\s*:\\s*([^;]+);', 'g'))]
      .map(match => match[1].trim());
    if (expected.length === 1 && expected[0] instanceof RegExp) {
      if (actual.length !== 1 || !expected[0].test(actual[0])) {
        errors.push(`Typography/font token changed: --${key}`);
      }
    } else if (actual.join('|') !== expected.join('|')) {
      errors.push(`Token contract changed: --${key} (got "${actual.join('|')}", expected "${expected.join('|')}")`);
    }
  }
} else {
  errors.push('Missing src/styles/tokens.css');
}

// Required typography scale tokens
if (exists('src/styles/typography.css')) {
  const typography = css('src/styles/typography.css');
  for (const key of [
    'text-scale', 'fs-wordmark', 'fs-page-title', 'fs-section-title',
    'fs-card-title', 'fs-body', 'fs-nav', 'fs-button', 'fs-table',
    'fs-input', 'fs-secondary', 'fs-badge', 'fs-metric',
  ]) {
    if (!new RegExp(`--${key}\\s*:`).test(typography)) {
      errors.push(`typography.css missing --${key}`);
    }
  }
} else {
  errors.push('Missing src/styles/typography.css');
}

// Required elevation shadow tokens in light and dark
if (exists('src/styles/shadows.css')) {
  const blocks = parseCssBlocks(css('src/styles/shadows.css'));
  const requiredShadows = [
    'shadow-xs', 'shadow-header-scrolled', 'shadow-bottom-nav', 'shadow-card',
    'shadow-popover', 'shadow-dialog', 'shadow-button-primary', 'shadow-button-secondary',
    'shadow-field-inset', 'shadow-tab-active', 'shadow-nav-active',
  ];
  for (const mode of ['light', 'dark']) {
    const names = new Set(
      blocks
        .filter(({selector}) => (mode === 'dark' ? selector.includes('.dark') : selector.trim() === ':root'))
        .flatMap(({body}) => [...body.matchAll(/--([\w-]+)\s*:/g)].map(m => m[1])),
    );
    for (const key of requiredShadows) {
      if (!names.has(key)) errors.push(`shadows.css ${mode} missing --${key}`);
    }
  }
} else {
  errors.push('Missing src/styles/shadows.css');
}

// 5. Independent operational status & frequency tokens (light + dark)
const requiredOperational = [
  'status-success', 'status-success-bg', 'status-success-border', 'status-success-fg',
  'status-warning', 'status-warning-bg', 'status-warning-border', 'status-warning-fg',
  'status-error', 'status-error-bg', 'status-error-border', 'status-error-fg',
  'status-info', 'status-info-bg', 'status-info-border', 'status-info-fg',
  'status-archived', 'status-archived-bg', 'status-archived-border', 'status-archived-fg',
  'freq-monthly', 'freq-monthly-bg', 'freq-monthly-border', 'freq-monthly-fg',
  'freq-quarterly', 'freq-quarterly-bg', 'freq-quarterly-border', 'freq-quarterly-fg',
  'freq-annual', 'freq-annual-bg', 'freq-annual-border', 'freq-annual-fg',
  'freq-exceptional', 'freq-exceptional-bg', 'freq-exceptional-border', 'freq-exceptional-fg',
  'freq-vendor', 'freq-vendor-bg', 'freq-vendor-border', 'freq-vendor-fg',
];
if (exists('src/styles/status.css')) {
  const blocks = parseCssBlocks(css('src/styles/status.css'));
  for (const mode of ['light', 'dark']) {
    const names = new Set(
      blocks
        .filter(({selector}) => (mode === 'dark' ? selector.includes('.dark') : selector.trim() === ':root'))
        .flatMap(({body}) => [...body.matchAll(/--([\w-]+)\s*:/g)].map(m => m[1])),
    );
    for (const key of requiredOperational) {
      if (!names.has(key)) errors.push(`status.css ${mode} missing --${key}`);
    }
  }
} else {
  errors.push('Missing src/styles/status.css');
}

// 6. Unified Barzilai theme defines identical light/dark semantic contracts and never overrides operational tokens
const requiredThemeTokens = [
  'background', 'foreground', 'card', 'card-foreground', 'card-top', 'card-bottom',
  'primary', 'primary-foreground', 'primary-top', 'primary-bottom', 'primary-border',
  'secondary', 'secondary-foreground', 'border', 'input', 'input-bg', 'ring',
  'sidebar', 'sidebar-foreground', 'sidebar-border', 'sidebar-active-bg',
  'sidebar-active-fg', 'sidebar-active-indicator', 'interactive-fg',
  'popover', 'popover-foreground', 'muted', 'muted-foreground', 'accent',
  'accent-foreground', 'accent-secondary', 'accent-secondary-top', 'accent-secondary-bottom',
  'accent-secondary-foreground', 'accent-secondary-fg', 'accent-secondary-soft',
  'gauge-track', 'gauge-start', 'gauge-end',
  'overlay', 'surface-elevated', 'destructive', 'destructive-foreground',
];
const paletteTokenSets = {};
for (const palette of ['barzilai']) {
  const rel = `src/styles/themes/${palette}.css`;
  if (!exists(rel)) {
    errors.push(`Missing theme palette file: ${rel}`);
    continue;
  }
  const source = css(rel);
  if (/--(?:status|freq)-[\w-]+\s*:/.test(source)) {
    errors.push('Palette overrides operational colors: ' + palette);
  }
  const blocks = parseCssBlocks(source);
  for (const mode of ['light', 'dark']) {
    const parts = blocks.filter(({selector}) => {
      const selectors = selector.split(',').map(s => s.trim());
      return mode === 'dark'
        ? selectors.includes(`.dark[data-theme='${palette}']`)
        : selectors.includes(`[data-theme='${palette}']`);
    });
    const names = new Set(
      parts.flatMap(({body}) =>
        [...body.matchAll(/--([\w-]+)\s*:\s*[^;\s][^;]*;/g)].map(match => match[1])),
    );
    for (const key of requiredThemeTokens) {
      if (!names.has(key)) errors.push(`${palette} ${mode} missing --${key}`);
    }
    paletteTokenSets[`${palette}:${mode}`] = names;
  }
}

// Verify exact light/dark token symmetry on the unified Barzilai theme
const barzilaiLight = paletteTokenSets['barzilai:light'];
const barzilaiDark = paletteTokenSets['barzilai:dark'];
if (barzilaiLight && barzilaiDark) {
  for (const token of barzilaiLight) {
    if (!barzilaiDark.has(token)) {
      errors.push(`Inconsistent theme contract: barzilai dark missing --${token} (defined in light)`);
    }
  }
  for (const token of barzilaiDark) {
    if (!barzilaiLight.has(token)) {
      errors.push(`Inconsistent theme contract: barzilai light missing --${token} (defined in dark)`);
    }
  }
}

// 7. Duplicate CSS custom property definitions within the same selector block
for (const file of styles) {
  for (const {selector, body} of parseCssBlocks(css(file))) {
    const seen = new Set();
    for (const match of body.matchAll(/--([\w-]+)\s*:/g)) {
      const prop = match[1];
      if (seen.has(prop)) {
        errors.push(`Duplicate custom property --${prop} in ${file} (${selector.slice(0, 60)})`);
      }
      seen.add(prop);
    }
  }
}

// 8. Validate CSS custom property references across styles and TSX files
const definedTokens = new Set();
for (const file of styles) {
  for (const match of css(file).matchAll(/--([\w-]+)\s*:/g)) {
    definedTokens.add(match[1]);
  }
}
const allowedRuntimePrefix = /^(?:tw-|radix-|color-|font-)/;
const varRefFiles = [
  ...styles,
  ...listFiles('src', file => /\.(ts|tsx)$/.test(file)),
];
for (const file of varRefFiles) {
  const source = file.endsWith('.css') ? css(file) : read(file);
  const localTokens = new Set();
  if (!file.endsWith('.css')) {
    for (const match of source.matchAll(/\[\s*['"]--([\w-]+)['"](?:\s+as\s+[^\]'"]+)?\s*\]\s*:/g)) {
      localTokens.add(match[1]);
    }
  }
  for (const match of source.matchAll(/var\(\s*--([\w-]+)\s*([,)])/g)) {
    const name = match[1];
    const hasFallback = match[2] === ',';
    if (hasFallback || allowedRuntimePrefix.test(name)) continue;
    if (!definedTokens.has(name) && !localTokens.has(name)) {
      errors.push(`Undefined CSS custom property reference --${name} in ${file}`);
    }
  }
}

// 9. No hardcoded visual colors in src/features/, src/components/, src/layouts/
const colorPattern = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch)\(\s*[^)]+\)/g;
for (const dir of ['features', 'components', 'layouts']) {
  for (const rel of listFiles(path.join('src', dir), file => /\.(ts|tsx)$/.test(file))) {
    const content = read(rel);
    const matches = content.match(colorPattern);
    if (matches) {
      errors.push(
        `Hardcoded visual color(s) (${Array.from(new Set(matches)).join(', ')}) found in ${rel}. Use design tokens instead.`,
      );
    }
  }
}

// 10. Guard against private documentation or dev-only pages leaking into public/ or dist/
if (exists('public/assets/aistudio')) {
  errors.push('Private historical docs must not reside under public/assets/aistudio (archive under docs/archive/)');
}
for (const mdFile of listFiles('public', file => /\.md$/i.test(file))) {
  errors.push(`Private/documentation Markdown file exposed in public/: ${mdFile}`);
}
} // end runSourceChecks

if (runDistChecks) {
  if (!exists('dist')) {
    if (mode === 'dist') {
      errors.push('Production build output directory dist/ does not exist. Run vite build first.');
    }
  } else {
    if (exists('dist/assets/aistudio')) {
      errors.push('Historical AI Studio docs leaked into production dist/assets/aistudio');
    }
    for (const mdFile of listFiles('dist', file => /\.md$/i.test(file))) {
      errors.push(`Markdown documentation leaked into production build: ${mdFile}`);
    }
    const distJsFiles = listFiles('dist', file => file.endsWith('.js'));
    if (mode === 'dist' && distJsFiles.length === 0) {
      errors.push('Production build output dist/ contains no JavaScript bundles.');
    }
    for (const jsFile of distJsFiles) {
      const bundle = read(jsFile);
      if (bundle.includes('DesignSystemPreview') || bundle.includes('/dev/design-system')) {
        errors.push(`Development-only DesignSystemPreview leaked into production bundle: ${jsFile}`);
      }
    }
  }
}

if (errors.length > 0) {
  console.error('Design governance check failed:');
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log(
  `Design governance check passed (mode=${mode}).`,
);
