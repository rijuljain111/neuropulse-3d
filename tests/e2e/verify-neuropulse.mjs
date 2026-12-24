import { spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';
import { chromium } from 'playwright';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const PROJECT_ROOT = resolve(__dirname, '../..');
const DEV_URL = 'http://localhost:5173';

function assert(condition, message) {
  if (!condition) {
    throw new Error(`E2E Assertion Failed: ${message}`);
  }
}

async function isServerReady(url) {
  try {
    const res = await fetch(url, { method: 'GET' });
    return res.ok;
  } catch {
    return false;
  }
}

async function waitForServer(url, timeoutMs = 30_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await isServerReady(url)) return;
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Timed out waiting for Vite dev server at ${url}`);
}

function startViteServer() {
  const isWindows = process.platform === 'win32';
  const child = spawn(
    isWindows ? 'cmd.exe' : 'npm',
    isWindows ? ['/c', 'npm', 'run', 'dev'] : ['run', 'dev'],
    {
      cwd: PROJECT_ROOT,
      stdio: 'pipe',
      env: { ...process.env },
    },
  );
  return child;
}

async function killProcessTree(child) {
  if (!child || child.exitCode !== null) return;
  if (process.platform === 'win32' && child.pid) {
    await new Promise((resolveKill) => {
      const killer = spawn('taskkill', ['/pid', String(child.pid), '/t', '/f'], {
        stdio: 'ignore',
      });
      killer.on('close', () => resolveKill());
      killer.on('error', () => resolveKill());
    });
  } else {
    child.kill('SIGTERM');
  }
}

async function launchSystemBrowser() {
  const launchOpts = {
    headless: true,
    args: [
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      '--use-gl=angle',
      '--use-angle=swiftshader',
    ],
  };

  try {
    return await chromium.launch({ ...launchOpts, channel: 'chrome' });
  } catch {
    return await chromium.launch({ ...launchOpts, channel: 'msedge' });
  }
}

/**
 * Checks a PNG buffer from Playwright screenshot for non-blank / non-uniform pixels.
 * Parses PNG IHDR + IDAT chunks using Node's built-in zlib without external dependencies.
 */
function analyzePngBuffer(pngBuffer) {
  const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  assert(
    pngBuffer.subarray(0, 8).equals(PNG_SIG),
    'Screenshot buffer is not a valid PNG',
  );

  let offset = 8;
  let width = 0;
  let height = 0;
  let colorType = 0;
  const idatChunks = [];

  while (offset < pngBuffer.length) {
    const length = pngBuffer.readUInt32BE(offset);
    const type = pngBuffer.subarray(offset + 4, offset + 8).toString('ascii');
    const data = pngBuffer.subarray(offset + 8, offset + 8 + length);

    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      colorType = data[9];
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') {
      break;
    }
    offset += 12 + length;
  }

  const bpp = colorType === 6 ? 4 : colorType === 2 ? 3 : 4;
  const raw = inflateSync(Buffer.concat(idatChunks));
  const stride = width * bpp + 1;

  let nonBackgroundPixels = 0;
  let brightPixels = 0;

  // Sample every 4th row and column for speed while checking unfiltered/raw variance
  // First unfilter scanlines properly for accurate RGB values
  const prevRow = Buffer.alloc(width * bpp);
  const currRow = Buffer.alloc(width * bpp);

  for (let y = 0; y < height; y += 1) {
    const rowStart = y * stride;
    const filter = raw[rowStart];
    for (let i = 0; i < width * bpp; i += 1) {
      const x = raw[rowStart + 1 + i];
      const a = i >= bpp ? currRow[i - bpp] : 0;
      const b = prevRow[i];
      const c = i >= bpp ? prevRow[i - bpp] : 0;

      let recon = x;
      if (filter === 1) recon = (x + a) & 0xff;
      else if (filter === 2) recon = (x + b) & 0xff;
      else if (filter === 3) recon = (x + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        const pr = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
        recon = (x + pr) & 0xff;
      }
      currRow[i] = recon;
    }

    if (y % 4 === 0) {
      for (let xPx = 0; xPx < width; xPx += 4) {
        const idx = xPx * bpp;
        const r = currRow[idx];
        const g = currRow[idx + 1];
        const b = currRow[idx + 2];
        // Background is #030408 (3, 4, 8)
        if (Math.abs(r - 3) > 8 || Math.abs(g - 4) > 8 || Math.abs(b - 8) > 8) {
          nonBackgroundPixels += 1;
        }
        if (r + g + b > 120) {
          brightPixels += 1;
        }
      }
    }
    currRow.copy(prevRow);
  }

  return { width, height, nonBackgroundPixels, brightPixels };
}

async function run() {
  let spawnedServer = null;
  let browser = null;

  try {
    const alreadyRunning = await isServerReady(DEV_URL);
    if (!alreadyRunning) {
      console.log('Starting Vite dev server...');
      spawnedServer = startViteServer();
      await waitForServer(DEV_URL, 35_000);
    } else {
      console.log('Using running Vite dev server at', DEV_URL);
    }

    browser = await launchSystemBrowser();
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const page = await context.newPage();

    const consoleErrors = [];
    const pageErrors = [];
    const failedResponses = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const loc = msg.location()?.url || '';
        consoleErrors.push(loc ? `${msg.text()} [${loc}]` : msg.text());
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });
    page.on('response', (res) => {
      if (res.status() >= 400) {
        failedResponses.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.goto(DEV_URL, { waitUntil: 'networkidle' });

    // 1. Verify WebGL canvas exists with non-zero dimensions and renders non-blank pixels
    const canvasLocator = page.locator(
      '[data-testid="brain-canvas-container"] canvas',
    );
    await canvasLocator.waitFor({ state: 'visible', timeout: 15_000 });
    const canvasBox = await canvasLocator.boundingBox();
    assert(
      canvasBox && canvasBox.width > 300 && canvasBox.height > 300,
      `Expected canvas > 300x300, got ${JSON.stringify(canvasBox)}`,
    );

    // Wait briefly for GLB/3D frame + bloom render
    await page.waitForTimeout(1200);
    const canvasShot = await page.screenshot({
      clip: {
        x: Math.round(canvasBox.x),
        y: Math.round(canvasBox.y),
        width: Math.round(canvasBox.width),
        height: Math.round(canvasBox.height),
      },
    });
    const pixelStats = analyzePngBuffer(canvasShot);
    console.log('Canvas pixel stats:', pixelStats);
    assert(
      pixelStats.nonBackgroundPixels > 50,
      `Expected non-blank WebGL canvas pixels, got ${pixelStats.nonBackgroundPixels}`,
    );

    // 2. Verify pre-loaded sessions and initial score > 0
    const s0Text = await page.getByTestId('timeline-session-0').innerText();
    const s1Text = await page.getByTestId('timeline-session-1').innerText();
    assert(s0Text.includes('Studying'), `Expected Studying in session-0, got: ${s0Text}`);
    assert(
      s1Text.includes('Playing Guitar'),
      `Expected Playing Guitar in session-1, got: ${s1Text}`,
    );

    const initialScoreText = await page.getByTestId('overall-score').innerText();
    const initialScore = Number.parseInt(initialScoreText, 10);
    assert(initialScore > 0, `Expected initial overall-score > 0, got ${initialScoreText}`);

    // 3. Log a new custom task and verify HUD updates + reload persistence
    await page.getByTestId('task-name-input').fill('Quantum Circuit Design');
    await page.getByTestId('duration-input').fill('45');
    await page.getByTestId('intensity-deep-flow').click();
    await page.getByTestId('log-activity-btn').click();

    await page.getByTestId('timeline-session-2').waitFor({ state: 'visible' });
    const s2Text = await page.getByTestId('timeline-session-2').innerText();
    assert(
      s2Text.includes('Quantum Circuit Design'),
      `Expected logged task in timeline-session-2, got: ${s2Text}`,
    );

    const postLogScore = Number.parseInt(
      await page.getByTestId('overall-score').innerText(),
      10,
    );
    assert(
      postLogScore >= initialScore,
      `Expected score after logging (${postLogScore}) >= initial (${initialScore})`,
    );

    const brodmannText = await page.getByTestId('brodmann-areas').innerText();
    assert(brodmannText.includes('BA '), `Expected Brodmann areas, got: ${brodmannText}`);
    await page.getByTestId('sparkline-chart').waitFor({ state: 'visible' });

    await page.reload({ waitUntil: 'networkidle' });
    const reloadedS2 = await page.getByTestId('timeline-session-2').innerText();
    assert(
      reloadedS2.includes('Quantum Circuit Design'),
      'Expected logged task to persist across reload',
    );

    // 4. Switch timeline pills and verify telemetry updates
    await page.getByTestId('timeline-session-0').click();
    const studyingNet = await page.getByTestId('dominant-network').innerText();
    const studyingLeft = await page.getByTestId('hemisphere-left-pct').innerText();
    const studyingScore = await page.getByTestId('overall-score').innerText();

    await page.getByTestId('timeline-session-1').click();
    const guitarNet = await page.getByTestId('dominant-network').innerText();
    const guitarLeft = await page.getByTestId('hemisphere-left-pct').innerText();

    assert(
      studyingNet !== guitarNet || studyingLeft !== guitarLeft,
      `Expected timeline switch to update HUD telemetry (${studyingNet}/${studyingLeft} vs ${guitarNet}/${guitarLeft})`,
    );

    await page.getByTestId('timeline-combined').click();
    const combinedScore = await page.getByTestId('overall-score').innerText();
    assert(
      Number.parseInt(combinedScore, 10) >= Number.parseInt(studyingScore, 10),
      'Expected combined score >= single-session score',
    );

    // 5. Toggle Focus Timer & verify ticking readout
    const timerBefore = await page.getByTestId('focus-timer-readout').innerText();
    await page.getByTestId('focus-timer-toggle').click();
    await page.waitForTimeout(1500);
    const timerAfter = await page.getByTestId('focus-timer-readout').innerText();
    assert(
      timerBefore !== timerAfter,
      `Expected Focus Timer readout to tick (${timerBefore} -> ${timerAfter})`,
    );
    await page.getByTestId('focus-timer-toggle').click();

    // 6. Camera presets & auto-rotate toggle
    await page.getByTestId('camera-preset-frontal').click();
    await page.waitForTimeout(350);
    await page.getByTestId('camera-preset-cerebellum').click();
    await page.waitForTimeout(350);
    await page.getByTestId('camera-preset-connectome').click();
    await page.waitForTimeout(550);
    await page.getByTestId('auto-rotate-toggle').click();
    await page.waitForTimeout(200);
    await page.getByTestId('auto-rotate-toggle').click();

    // 7. Click 3D brain canvas to open region tooltip & close it
    const cx = canvasBox.x + canvasBox.width * 0.5;
    const cy = canvasBox.y + canvasBox.height * 0.5;
    const probeOffsets = [
      [0, 0],
      [-40, -25],
      [40, -25],
      [0, -45],
      [-55, 10],
      [55, 10],
      [0, 35],
    ];

    let tooltipOpened = false;
    for (const [dx, dy] of probeOffsets) {
      await page.mouse.click(cx + dx, cy + dy);
      await page.waitForTimeout(180);
      if (await page.getByTestId('region-tooltip').isVisible()) {
        tooltipOpened = true;
        break;
      }
    }
    assert(tooltipOpened, 'Expected clicking 3D brain canvas to open region-tooltip');

    const tooltipText = await page.getByTestId('region-tooltip').innerText();
    assert(
      tooltipText.trim().length > 20,
      `Expected anatomical rationale inside region-tooltip, got: ${tooltipText}`,
    );

    // 7b. Responsive narrow-viewport regression check for floating RegionTooltip (tablet & mobile)
    for (const vp of [
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(vp);
      await page.waitForTimeout(150);
      const tooltipBox = await page.getByTestId('region-tooltip').boundingBox();
      assert(
        tooltipBox &&
          tooltipBox.width >= 260 &&
          tooltipBox.y >= 0 &&
          tooltipBox.x >= 0 &&
          tooltipBox.x + tooltipBox.width <= vp.width,
        `Expected unclipped region-tooltip (>=260px wide, y>=0) at ${vp.width}x${vp.height}, got ${JSON.stringify(tooltipBox)}`,
      );
    }

    await page.getByTestId('region-tooltip-close').click();
    await page.getByTestId('region-tooltip').waitFor({ state: 'hidden' });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(150);

    // 8. Clear sessions & verify empty state persists across reload
    await page.getByTestId('clear-sessions-btn').click();
    const clearedScore = (await page.getByTestId('overall-score').innerText()).trim();
    const clearedNetwork = (await page.getByTestId('dominant-network').innerText()).trim();
    assert(clearedScore === '0', `Expected cleared score "0", got "${clearedScore}"`);
    assert(
      clearedNetwork === 'Resting State',
      `Expected cleared network "Resting State", got "${clearedNetwork}"`,
    );

    await page.reload({ waitUntil: 'networkidle' });
    const persistedScore = (await page.getByTestId('overall-score').innerText()).trim();
    const persistedNetwork = (await page.getByTestId('dominant-network').innerText()).trim();
    assert(
      persistedScore === '0' && persistedNetwork === 'Resting State',
      `Expected cleared state to persist after reload, got score="${persistedScore}", network="${persistedNetwork}"`,
    );

    assert(
      consoleErrors.length === 0,
      `Console errors detected: ${consoleErrors.join(' | ')} (HTTP >=400: ${failedResponses.join(', ')})`,
    );
    assert(
      pageErrors.length === 0,
      `Uncaught page errors detected: ${pageErrors.join(' | ')}`,
    );

    console.log('All NeuroPulse 3D Live WebGL E2E checks PASSED!');
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    if (spawnedServer) {
      await killProcessTree(spawnedServer);
    }
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
