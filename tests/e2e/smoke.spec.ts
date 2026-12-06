import { expect, test, type Page } from '@playwright/test';

// UI/gameplay checks must not create sessions or scores on the production backend.
async function stubCommunityApi(page: Page): Promise<void> {
  await page.route('https://api.browsergame.fun/**', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ player: { id: 'test-player', handle: 'Test climber' }, sessionId: 'test-run', items: [], nextCursor: null }),
  }));
}


test.describe('Robo Climb Desktop, Mobile & SEO Verification', () => {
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

    await stubCommunityApi(page);
    await page.goto('/');
    await expect(page.locator('#site-showcase')).toBeVisible();
    await expect(page.locator('#site-showcase video')).toBeVisible();

    // SEO metadata & semantic structure check
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      'https://roboclimb.browsergame.fun/',
    );
    await expect(page.locator('h1')).toHaveCount(1);
    const jsonLdCount = await page.locator('script[type="application/ld+json"]').count();
    expect(jsonLdCount).toBe(4);

    // Click Play CTA on the hero page to open the in-game menu
    await page.locator('[data-testid="btn-open-game"]').click();
    await expect(page.locator('.title-logo')).toHaveText('ROBO CLIMB');
    await expect(page.locator('#game-canvas')).toBeVisible();
    await expect(page.locator('h1')).toHaveCount(1);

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

    // Jump (Space) while rotating screen via pointer-lock / mouse drag & Q/E keys without errors
    await page.evaluate(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true }));
      const canvas = document.getElementById('game-canvas')!;
      if (!document.pointerLockElement) {
        canvas.dispatchEvent(
          new MouseEvent('mousedown', { bubbles: true, button: 0, clientX: 640, clientY: 360 }),
        );
      }
      window.dispatchEvent(
        new MouseEvent('mousemove', {
          bubbles: true,
          clientX: 740,
          clientY: 330,
          movementX: 80,
          movementY: -20,
        }),
      );
      if (!document.pointerLockElement) {
        window.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, button: 0 }));
      }
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', bubbles: true }));
      await new Promise((r) => setTimeout(r, 120));
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE', bubbles: true }));
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', bubbles: true }));
    });
    await expect(page.locator('#hud-height')).toBeVisible();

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

  test('mobile browses in portrait, gates play until landscape, and activates touch controls', async ({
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

    await stubCommunityApi(page);
    await page.goto('/');
    await expect(page.locator('.orientation-guard')).toBeHidden();
    await expect(page.locator('#site-showcase')).toBeVisible();
    await expect(page.locator('h1')).toHaveCount(1);
    await page.locator('[data-testid="btn-open-game"]').click();
    await expect(page.locator('#game-intro')).toBeVisible();
    await expect(page.locator('#game-controls')).toBeVisible();
    await page.locator('[data-testid="btn-settings"]').click();
    await expect(page.locator('#s-touch-mode')).toBeVisible();
    await page.locator('[data-act="back"]').click();
    await page.locator('[data-testid="btn-play"]').click();
    await expect(page.locator('.orientation-guard')).toHaveClass(/visible/);
    await page.locator('[data-testid="btn-cancel-landscape"]').click();
    await expect(page.locator('.orientation-guard')).toBeHidden();
    await expect(page.locator('h1')).toHaveCount(1);
    await page.locator('[data-testid="btn-play"]').click();
    await expect(page.locator('.orientation-guard')).toHaveClass(/visible/);
    await expect(page.locator('[data-testid="btn-enter-landscape"]')).toBeVisible();

    // Rotate to mobile landscape (exit fullscreen if Chromium headless entered it on Play)
    await page.evaluate(async () => {
      if (document.fullscreenElement) await document.exitFullscreen();
    });
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(page.locator('.orientation-guard')).not.toHaveClass(/visible/);
    // The selected level starts after rotation; no second tap is required.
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

    // Hold Jump button and drag across screen to rotate camera simultaneously
    const jumpBox = await page.locator('[data-testid="touch-btn-jump"]').boundingBox();
    expect(jumpBox).not.toBeNull();
    const jx = jumpBox!.x + jumpBox!.width / 2;
    const jy = jumpBox!.y + jumpBox!.height / 2;
    await page.mouse.move(jx, jy);
    await page.mouse.down();
    await expect(page.locator('[data-testid="touch-btn-jump"]')).toHaveAttribute(
      'data-held',
      'true',
    );
    await page.mouse.move(jx - 90, jy - 30, { steps: 6 });
    await expect(page.locator('[data-testid="touch-btn-jump"]')).toHaveAttribute(
      'data-held',
      'true',
    );
    await page.mouse.up();
    await expect(page.locator('[data-testid="touch-btn-jump"]')).not.toHaveAttribute(
      'data-held',
      'true',
    );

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

    await page.locator('[data-act="back"]').click();
    await page.locator('[data-act="title"]').click();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator('.orientation-guard')).toBeHidden();
    await expect(page.locator('#game-intro')).toBeVisible();
    await expect(page.locator('h1')).toHaveCount(1);
    await context.close();
    expect(errors).toEqual([]);
  });
});
