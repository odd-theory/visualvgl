import { expect, test } from '@playwright/test';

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
