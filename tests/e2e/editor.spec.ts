import { expect, test } from '@playwright/test';

test('binds and drags a wheel selector in preview', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.save-status')).toHaveText('Saved');
  await page.getByRole('button', { name: 'Wheel selector' }).click();
  const binding = page.locator('.inspector-section').filter({ hasText: 'Data binding' });
  await binding.locator('select').first().selectOption('level');
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  const wheel = page.locator('[data-element-type="carousel"]');
  const box = await wheel.boundingBox();
  expect(box).not.toBeNull();
  const x = box!.x + 8,
    y = box!.y + box!.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + ((38 * box!.width) / 160) * 1.1, { steps: 4 });
  await page.mouse.up();
  await expect(
    page.locator('.sim-variable').filter({ hasText: 'level' }).locator('input'),
  ).toHaveValue('3');
});

test('exposes and edits an instance text property', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.save-status')).toHaveText('Saved');
  await page.locator('.layers').getByText('Open Settings', { exact: true }).click();
  await page.getByRole('button', { name: 'Save selection as component' }).click();
  const dialog = page.getByRole('dialog', { name: 'Save component' });
  await dialog.getByRole('button', { name: 'Save component' }).click();
  await page
    .locator('button[title="Add an instance to the canvas"]')
    .filter({ hasText: 'Open Settings' })
    .click();
  await page.getByRole('button', { name: 'Expose component property' }).click();
  await page.getByLabel('Property name').fill('Caption');
  await page.getByLabel('Property field').selectOption('text');
  await page.getByRole('button', { name: 'Expose property', exact: true }).click();
  await page.getByLabel('Caption', { exact: true }).fill('Open menu');
  await expect(page.getByLabel('Caption', { exact: true })).toHaveValue('Open menu');
  await page.getByLabel('Variant name').fill('Menu');
  await page.getByRole('button', { name: 'Save current as variant' }).click();
  await page.getByLabel('Caption', { exact: true }).fill('Other');
  await page.getByLabel('Design variant').selectOption({ label: 'Menu' });
  await page.getByRole('button', { name: 'Apply variant' }).click();
  await expect(page.getByLabel('Caption', { exact: true })).toHaveValue('Open menu');
});

test('clips preview content without clipping editable layer controls', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.save-status')).toHaveText('Saved');
  const content = page.locator('[data-display-content]');
  await expect(content).not.toHaveAttribute('clip-path');
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(content).toHaveAttribute('clip-path', /^url\(#/);
});

test('adds and undoes an editable gauge scale', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.save-status')).toHaveText('Saved');
  await expect(page.getByLabel('Project name')).toBeVisible();
  await page.getByRole('button', { name: 'Gauge scale' }).click();
  await page
    .getByRole('dialog', { name: 'Create gauge scale' })
    .getByRole('button', { name: 'Create scale' })
    .click();
  await expect(page.locator('.layers').getByText('Gauge scale', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /Undo/ }).click();
  await expect(page.locator('.layers').getByText('Gauge scale', { exact: true })).toHaveCount(0);
});

test('creates a gauge scale with a bound warning needle', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.save-status')).toHaveText('Saved');
  await page.getByRole('button', { name: 'Gauge scale' }).click();
  const dialog = page.getByRole('dialog', { name: 'Create gauge scale' });
  await dialog.getByLabel('Warning zone', { exact: true }).check();
  await dialog.getByLabel('Needle variable').selectOption('level');
  await dialog.getByLabel('Use warning-zone color at its starting value').check();
  await dialog.getByRole('button', { name: 'Create scale' }).click();
  await expect(page.locator('.layers').getByText('Needle', { exact: true })).toBeVisible();
});

test('preflights LVGL export before download', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.save-status')).toHaveText('Saved');
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Export LVGL source' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('Review the output before downloading.')).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
});

test('keeps a renamed project in the local library after reload', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.save-status')).toHaveText('Saved');
  await page.getByLabel('Project name').fill('Integration gauge');
  await expect(page.locator('.save-status')).toHaveText('Saving…');
  await expect(page.locator('.save-status')).toHaveText('Saved');
  await page.reload();
  await expect(page.getByLabel('Project name')).toHaveValue('Integration gauge');
  await page.getByRole('button', { name: 'Local projects' }).click();
  await expect(
    page.getByRole('dialog', { name: 'Local projects' }).getByText('Integration gauge'),
  ).toBeVisible();
});
