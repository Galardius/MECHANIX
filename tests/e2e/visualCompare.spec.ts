import {writeFileSync, existsSync, readFileSync, readdirSync} from 'node:fs';
import path from 'node:path';
import {expect, test} from '@playwright/test';
import {renderReview} from './visualScenarios';

const root = path.resolve('visual-review');
const shell = ['shell-header-desktop.png', 'shell-sidebar.png', 'shell-header-mobile.png', 'shell-mobile-nav.png'];
const approved = path.join(root, 'approved');
const files = existsSync(approved) ? readdirSync(approved).filter(f => /\.png$/i.test(f)) : [];

for (const device of ['desktop', 'mobile'] as const) {
  test('shell references and approved screens ' + device, async ({page}, info) => {
    test.setTimeout(120_000);
    const belongs = (name: string) => name.includes('mobile') === (device === 'mobile');
    const pending = new Set([...shell, ...files].filter(belongs));
    await renderReview(page, device, (name, image) => {
      if (!pending.delete(name)) return;
      const folder = files.includes(name) ? 'approved' : 'shell';
      const reference = readFileSync(path.join(root, folder, name));
      if (!image.equals(reference)) {
        writeFileSync(info.outputPath(name), image);
        info.attachments.push({name, body: image, contentType: 'image/png'});
        expect.soft(image.equals(reference), 'Visual drift: ' + name).toBe(true);
      }
    }, !files.some(belongs));
    expect([...pending], 'Missing render scenarios').toEqual([]);
  });
}

test('full-screen approval status', () => {
  test.skip(!files.length, 'Awaiting explicit approval of full screens');
  expect(files.length).toBeGreaterThan(0);
});
