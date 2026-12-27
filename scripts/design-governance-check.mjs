import fs from 'fs';
import path from 'path';

const root = process.cwd();
const errors = [];

function read(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

function css(file) {
  return read(file).replace(/\/\*[\s\S]*?\*\//g, '');
}

const styleRoot = 'src/styles';
const styles = fs.readdirSync(styleRoot, {recursive: true})
  .filter(file => file.endsWith('.css'))
  .map(file => path.join(styleRoot, file));
for (const file of styles) {
  const source = css(file);
  for (const [, selectors, body] of source.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (selectors.split(',').some(sel => /^(html|body|:root|#root)$/i.test(sel.trim())) &&
        /(?:^|;)\s*overflow(?:-x|-inline)?\s*:\s*(?:clip|hidden)\b/i.test(body)) {
      errors.push('Global overflow masking in ' + file);
    }
  }
}
for (const file of ['index.html', ...styles]) {
  if (/fonts\.(?:googleapis|gstatic)\.com/i.test(read(file))) {
    errors.push('External font dependency in ' + file);
  }
}

const dimensions = {
  'sidebar-width': ['14.5rem'],
  'sidebar-width-collapsed': ['4rem'],
  'header-height': ['4rem', '3.5rem'],
  'bottom-nav-height': ['4rem'],
  'mobile-drawer-max': ['20rem'],
  'radius-card': ['0.75rem'],
  'duration-default': ['220ms'],
};
const tokens = css('src/styles/tokens.css');
for (const [key, expected] of Object.entries(dimensions)) {
  const actual = [...tokens.matchAll(new RegExp('--' + key + '\\s*:\\s*([^;]+);', 'g'))]
    .map(match => match[1].trim());
  if (actual.join('|') !== expected.join('|')) errors.push('Shell dimension changed: ' + key);
}

const required = [
  'background', 'foreground', 'card', 'card-foreground', 'primary', 'primary-foreground',
  'secondary', 'border', 'input', 'ring', 'sidebar', 'sidebar-active-bg', 'sidebar-active-fg',
  'sidebar-active-indicator', 'interactive-fg', 'popover', 'popover-foreground',
  'muted-foreground', 'overlay', 'primary-top', 'primary-bottom', 'surface-elevated',
];
for (const palette of ['mechanix-blue', 'ice-blue', 'graphite', 'neutral']) {
  const source = css('src/styles/themes/' + palette + '.css');
  if (/--(?:status|freq)-[\w-]+\s*:/.test(source)) {
    errors.push('Palette overrides operational colors: ' + palette);
  }
  const blocks = [...source.matchAll(/([^{}]+)\{([^{}]*)\}/g)];
  for (const mode of ['light', 'dark']) {
    const parts = blocks.filter(([, selectors]) =>
      selectors.includes(`[data-theme='${palette}']`) && selectors.includes('.dark') === (mode === 'dark'));
    const names = new Set(parts.flatMap(([, , body]) =>
      [...body.matchAll(/--([\w-]+)\s*:\s*[^;\s][^;]*;/g)].map(match => match[1])));
    for (const key of required) {
      if (!names.has(key)) errors.push(`${palette} ${mode} missing --${key}`);
    }
  }
}

// 4. No hardcoded hex colors in src/features/ TSX files (except theme swatch previews)
const swatchAllowlist = new Set([
  path.normalize('src/features/settings/AppearanceControls.tsx'),
]);

function walk(dir) {
  const entries = fs.readdirSync(dir, {withFileTypes: true});
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
    } else if (entry.name.endsWith('.tsx')) {
      const rel = path.normalize(path.relative(root, full));
      if (swatchAllowlist.has(rel)) continue;
      const content = fs.readFileSync(full, 'utf8');
      const hexMatches = content.match(/#[0-9a-fA-F]{3,8}\b/g);
      if (hexMatches) {
        errors.push(
          `Hardcoded hex color(s) (${Array.from(new Set(hexMatches)).join(', ')}) found in ${rel}. Use design tokens instead.`,
        );
      }
    }
  }
}

for (const dir of ['features', 'components', 'layouts']) walk(path.join(root, 'src', dir));

if (errors.length > 0) {
  console.error('Design governance check failed:');
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log('Design governance check passed (tokens, overflow, fonts, feature hex guard).');
