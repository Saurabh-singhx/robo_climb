import { expect, test } from '@playwright/test';

test.describe('Robo Climb (NEON ASCENT) Desktop, Mobile & SEO Verification', () => {
  test('desktop: renders SEO metadata, title, settings, level select, gameplay, pause, and zero errors', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => {
      errors.push(err.message);
    });

    await page.goto('/');
    await expect(page.locator('.title-logo')).toHaveText('NEON ASCENT');
    await expect(page.locator('#game-canvas')).toBeVisible();

    // SEO metadata & semantic structure check
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      'https://roboclimb.browsergame.fun/',
    );
    await expect(page.locator('h1')).toHaveCount(1);
    const jsonLdCount = await page.locator('script[type="application/ld+json"]').count();
    expect(jsonLdCount).toBe(3);

    // Open Settings and verify Touch Controls section exists
    await page.locator('[data-testid="btn-settings"]').click();
    await expect(page.locator('#s-touch-mode')).toBeVisible();
    await page.locator('[data-act="back"]').click();

    // Open Level Select and verify 10 towers
    await page.locator('[data-testid="btn-levels"]').click();
    await expect(page.locator('[data-lvl]')).toHaveCount(10);
    await page.locator('[data-act="back"]').click();

    // Start Level 1
    await page.locator('[data-testid="btn-play"]').click();
    await expect(page.locator('#hud-height')).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(500);

    // Pause and verify level name preserved across settings sub-menu
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-screen="pause"]')).toBeVisible();
    await expect(page.locator('[data-screen="pause"] .title-sub')).toHaveText('First Steps');
    await page.locator('[data-act="settings"]').click();
    await page.locator('[data-act="back"]').click();
    await expect(page.locator('[data-screen="pause"] .title-sub')).toHaveText('First Steps');
    await page.locator('[data-testid="btn-resume"]').click();
    await expect(page.locator('#hud-height')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('mobile portrait shows orientation guard and landscape activates joystick + Jump/Dash with zero overlaps', async ({
    browser,
  }) => {
    const errors: string[] = [];
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const page = await context.newPage();
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => {
      errors.push(err.message);
    });

    await page.goto('/');
    await expect(page.locator('.orientation-guard')).toHaveClass(/visible/);
    await expect(page.locator('[data-testid="btn-enter-landscape"]')).toBeVisible();

    // Rotate to mobile landscape
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(page.locator('.orientation-guard')).not.toHaveClass(/visible/);
    await expect(page.locator('[data-testid="btn-play"]')).toBeVisible();

    // Start climb and verify left joystick + right Jump & Dash + top utility buttons
    await page.locator('[data-testid="btn-play"]').click();
    await expect(page.locator('#hud-height')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('[data-testid="touch-joystick"]')).toBeVisible();
    await expect(page.locator('[data-testid="touch-btn-jump"]')).toBeVisible();
    await expect(page.locator('[data-testid="touch-btn-dash"]')).toBeVisible();
    await expect(page.locator('[data-testid="touch-fullscreen"]')).toBeVisible();
    await expect(page.locator('[data-testid="touch-respawn"]')).toBeVisible();
    await expect(page.locator('[data-testid="touch-pause"]')).toBeVisible();
    await expect(page.locator('#hud-root')).toHaveClass(/with-touch/);

    // Verify ergonomic touch target dimensions (>= 44x44px), zero overflow, and zero UI overlaps
    const layoutMetrics = await page.evaluate(() => {
      const overflow = document.documentElement.scrollWidth > window.innerWidth;
      const rectOf = (sel: string) => {
        const el = document.querySelector(sel);
        const r = el?.getBoundingClientRect();
        return r
          ? {
              left: r.left,
              right: r.right,
              top: r.top,
              bottom: r.bottom,
              width: r.width,
              height: r.height,
            }
          : null;
      };
      const overlaps = (a: ReturnType<typeof rectOf>, b: ReturnType<typeof rectOf>): boolean => {
        if (!a || !b || a.width === 0 || b.width === 0) return false;
        return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
      };
      const ids = [
        'touch-btn-jump',
        'touch-btn-dash',
        'touch-fullscreen',
        'touch-respawn',
        'touch-pause',
      ];
      const sizes = ids.map((id) => {
        const r = rectOf(`[data-testid="${id}"]`);
        return { id, width: r?.width ?? 0, height: r?.height ?? 0 };
      });
      const promptRect = rectOf('#hud-prompt');
      const toastRect = rectOf('.toast-stack');
      const joyRect = rectOf('[data-testid="touch-joystick"]');
      const dashBtnRect = rectOf('[data-testid="touch-btn-dash"]');
      const metricsCard = rectOf('.hud-metrics');
      const respawnBtn = rectOf('[data-testid="touch-respawn"]');
      const fullBtn = rectOf('[data-testid="touch-fullscreen"]');
      const altCard = rectOf('.hud-altitude-card');

      return {
        overflow,
        sizes,
        promptOverlapsToast: overlaps(promptRect, toastRect),
        promptOverlapsJoy: overlaps(promptRect, joyRect),
        promptOverlapsDash: overlaps(promptRect, dashBtnRect),
        metricsOverlapsRespawn: overlaps(metricsCard, respawnBtn),
        altOverlapsFullscreen: overlaps(altCard, fullBtn),
      };
    });

    expect(layoutMetrics.overflow).toBe(false);
    expect(layoutMetrics.promptOverlapsToast).toBe(false);
    expect(layoutMetrics.promptOverlapsJoy).toBe(false);
    expect(layoutMetrics.promptOverlapsDash).toBe(false);
    expect(layoutMetrics.metricsOverlapsRespawn).toBe(false);
    expect(layoutMetrics.altOverlapsFullscreen).toBe(false);
    for (const s of layoutMetrics.sizes) {
      expect(s.width).toBeGreaterThanOrEqual(44);
      expect(s.height).toBeGreaterThanOrEqual(44);
    }

    // Pause via touch Pause button
    await page.locator('[data-testid="touch-pause"]').click();
    await expect(page.locator('[data-screen="pause"]')).toBeVisible();
    await expect(page.locator('[data-testid="touch-joystick"]')).toBeHidden();

    // Check Settings and Level Select fit in landscape without horizontal overflow
    await page.locator('[data-act="settings"]').click();
    await expect(page.locator('#s-touch-mode')).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    await page.locator('[data-act="back"]').click();

    await page.locator('[data-act="levels"]').click();
    await expect(page.locator('[data-lvl]')).toHaveCount(10);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);

    await context.close();
    expect(errors).toEqual([]);
  });
});
