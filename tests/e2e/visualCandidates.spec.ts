import {mkdirSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {test} from '@playwright/test';
import {renderReview} from './visualScenarios';

const dir = path.resolve('visual-review/candidates');
for (const device of ['desktop', 'mobile'] as const) {
  test('generate review candidates ' + device, async ({page}) => {
    test.setTimeout(120_000);
    mkdirSync(dir, {recursive: true});
    await renderReview(page, device, (name, image) => writeFileSync(path.join(dir, name), image));
  });
}
