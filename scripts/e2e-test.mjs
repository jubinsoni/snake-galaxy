import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { chromium } from 'playwright-core';

const ROOT = resolve(process.cwd());
const DIST_DIR = join(ROOT, 'dist');
const EDGE_PATH =
  process.env.EDGE_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const CAPTURE_DIR =
  process.env.E2E_CAPTURE_DIR ||
  'C:\\Users\\jubin\\.gemini\\antigravity\\scratch\\teamwork\\4a169186-1282-44cc-ac46-633f99fde54f\\.agents\\teamwork\\orchestrator_1\\captures';

const YT_SDK_URL = 'https://www.youtube.com/game_api/v1';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm'
};

function startStaticServer(rootDir) {
  return new Promise((resolvePromise, reject) => {
    const server = createServer((req, res) => {
      try {
        const reqPath = (req.url || '/').split('?')[0];
        let relPath = decodeURIComponent(reqPath === '/' ? '/index.html' : reqPath);
        relPath = relPath.replace(/^\/+/, '');
        const safePath = normalize(join(rootDir, relPath));
        if (!safePath.startsWith(rootDir)) {
          res.writeHead(403);
          res.end('Forbidden');
          return;
        }
        if (!existsSync(safePath) || statSync(safePath).isDirectory()) {
          res.writeHead(404);
          res.end('Not found');
          return;
        }
        const ext = extname(safePath).toLowerCase();
        res.writeHead(200, {
          'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
          'Cache-Control': 'no-store'
        });
        res.end(readFileSync(safePath));
      } catch (err) {
        res.writeHead(500);
        res.end(String(err));
      }
    });

    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        reject(new Error('Failed to obtain ephemeral server port'));
        return;
      }
      resolvePromise({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function buildMockYtSdkScript() {
  return `
    (() => {
      const state = {
        audioEnabled: true,
        firstFrameReadyCalls: 0,
        gameReadyCalls: 0,
        isAudioEnabledCalls: 0,
        onPauseRegistrations: 0,
        onResumeRegistrations: 0,
        onAudioRegistrations: 0,
        loadDataCalls: 0,
        saveDataCalls: [],
        sendScoreCalls: [],
        cloudData: ''
      };
      const pauseCbs = new Set();
      const resumeCbs = new Set();
      const audioCbs = new Set();

      window.__YT_MOCK__ = {
        state,
        triggerPause() {
          for (const cb of pauseCbs) cb();
        },
        triggerResume() {
          for (const cb of resumeCbs) cb();
        },
        setAudioEnabled(enabled) {
          state.audioEnabled = Boolean(enabled);
          for (const cb of audioCbs) cb(state.audioEnabled);
        }
      };

      window.ytgame = {
        IN_PLAYABLES_ENV: true,
        game: {
          firstFrameReady() {
            state.firstFrameReadyCalls += 1;
          },
          gameReady() {
            state.gameReadyCalls += 1;
          },
          async loadData() {
            state.loadDataCalls += 1;
            return state.cloudData;
          },
          async saveData(data) {
            state.saveDataCalls.push(String(data));
            state.cloudData = String(data);
          }
        },
        engagement: {
          async sendScore(scoreObj) {
            state.sendScoreCalls.push(scoreObj);
          }
        },
        system: {
          isAudioEnabled() {
            state.isAudioEnabledCalls += 1;
            return state.audioEnabled;
          },
          onAudioEnabledChange(cb) {
            state.onAudioRegistrations += 1;
            audioCbs.add(cb);
            return () => audioCbs.delete(cb);
          },
          onPause(cb) {
            state.onPauseRegistrations += 1;
            pauseCbs.add(cb);
            return () => pauseCbs.delete(cb);
          },
          onResume(cb) {
            state.onResumeRegistrations += 1;
            resumeCbs.add(cb);
            return () => resumeCbs.delete(cb);
          }
        }
      };
    })();
  `;
}

async function waitUntil(page, predicate, description, timeoutMs = 10000, pollMs = 50) {
  const deadline = Date.now() + timeoutMs;
  let lastSnap = null;
  while (Date.now() < deadline) {
    lastSnap = await page.evaluate(() => window.__GAME_DEBUG__?.getSnapshot() ?? null);
    if (lastSnap && predicate(lastSnap)) {
      return lastSnap;
    }
    await page.waitForTimeout(pollMs);
  }
  throw new Error(
    `Timed out after ${timeoutMs}ms waiting for: ${description}. Last snapshot: ${JSON.stringify(lastSnap)}`
  );
}

async function attachDiagnostics(page, allowedOrigin) {
  const consoleErrors = [];
  const pageErrors = [];
  const unexpectedRequests = [];
  const failedRequests = [];

  await page.addInitScript(() => {
    window.__E2E_WEBGL_LOST__ = false;
    window.addEventListener(
      'webglcontextlost',
      (e) => {
        window.__E2E_WEBGL_LOST__ = true;
        console.error('webglcontextlost event observed', e);
      },
      true
    );
  });

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err instanceof Error ? err.message : String(err));
  });
  page.on('requestfailed', (req) => {
    failedRequests.push(`${req.url()} (${req.failure()?.errorText || 'failed'})`);
  });

  return {
    consoleErrors,
    pageErrors,
    unexpectedRequests,
    failedRequests,
    async installRoute(ytSdkBody) {
      await page.route('**/*', async (route) => {
        const url = route.request().url();
        if (url === YT_SDK_URL) {
          await route.fulfill({
            status: 200,
            contentType: 'application/javascript; charset=utf-8',
            body: ytSdkBody
          });
          return;
        }
        if (url.startsWith(allowedOrigin + '/') || url === allowedOrigin || url.startsWith('data:') || url.startsWith('blob:')) {
          await route.continue();
          return;
        }
        unexpectedRequests.push(url);
        await route.abort('blockedbyclient');
      });
    },
    async assertZeroErrors(label) {
      const webglCheck = await page.evaluate(() => {
        const fallback = document.getElementById('webgl-fallback');
        const fallbackVisible = fallback ? getComputedStyle(fallback).display !== 'none' : true;
        const canvases = document.querySelectorAll('canvas');
        return {
          webglLost: Boolean(window.__E2E_WEBGL_LOST__),
          fallbackVisible,
          canvasCount: canvases.length
        };
      });

      assert.equal(webglCheck.fallbackVisible, false, `${label}: WebGL fallback overlay became visible`);
      assert.equal(webglCheck.webglLost, false, `${label}: WebGL context lost`);
      assert.ok(webglCheck.canvasCount >= 2, `${label}: Expected >= 2 canvases (WebGL + HUD), got ${webglCheck.canvasCount}`);
      assert.deepEqual(unexpectedRequests, [], `${label}: Unexpected external requests: ${unexpectedRequests.join(', ')}`);
      assert.deepEqual(failedRequests, [], `${label}: Failed network requests: ${failedRequests.join(', ')}`);
      assert.deepEqual(consoleErrors, [], `${label}: Console errors: ${consoleErrors.join(' | ')}`);
      assert.deepEqual(pageErrors, [], `${label}: Uncaught page errors: ${pageErrors.join(' | ')}`);
    }
  };
}

async function run() {
  if (!existsSync(DIST_DIR)) {
    throw new Error('dist/ does not exist. Run `npm run build` first.');
  }
  if (!existsSync(EDGE_PATH)) {
    throw new Error(`Microsoft Edge not found at ${EDGE_PATH}`);
  }

  mkdirSync(CAPTURE_DIR, { recursive: true });

  const { server, baseUrl } = await startStaticServer(DIST_DIR);
  let browser;
  const capturedFiles = [];

  try {
    browser = await chromium.launch({
      executablePath: EDGE_PATH,
      headless: true,
      args: [
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-webgl',
        '--enable-unsafe-swiftshader',
        '--ignore-gpu-blocklist',
        '--no-sandbox'
      ]
    });

    // =========================================================================
    // CHECK A: Mocked ytgame SDK in 9:16 Portrait (450x800)
    // =========================================================================
    console.log('--- Check A: Mocked ytgame SDK in 9:16 Portrait (450x800) ---');
    const contextA = await browser.newContext({
      viewport: { width: 450, height: 800 },
      deviceScaleFactor: 1
    });
    const pageA = await contextA.newPage();
    const diagA = await attachDiagnostics(pageA, baseUrl);
    await diagA.installRoute(buildMockYtSdkScript());

    await pageA.goto(`${baseUrl}/index.html`, { waitUntil: 'domcontentloaded' });
    await pageA.waitForFunction(() => Boolean(window.__GAME_DEBUG__));

    // Verify ytgame lifecycle hooks
    await pageA.waitForFunction(
      () =>
        Boolean(window.__YT_MOCK__) &&
        window.__YT_MOCK__.state.firstFrameReadyCalls >= 1 &&
        window.__YT_MOCK__.state.gameReadyCalls >= 1
    );

    const ytInitState = await pageA.evaluate(() => window.__YT_MOCK__.state);
    assert.equal(ytInitState.firstFrameReadyCalls, 1, 'firstFrameReady should be called once');
    assert.equal(ytInitState.gameReadyCalls, 1, 'gameReady should be called once');
    assert.ok(ytInitState.isAudioEnabledCalls >= 1, 'isAudioEnabled should be queried');
    assert.ok(ytInitState.onPauseRegistrations >= 1, 'onPause callback should be registered');
    assert.ok(ytInitState.onResumeRegistrations >= 1, 'onResume callback should be registered');
    assert.ok(ytInitState.onAudioRegistrations >= 1, 'onAudioEnabledChange callback should be registered');
    assert.ok(ytInitState.loadDataCalls >= 1, 'loadData should be called on startup');

    let snap = await pageA.evaluate(() => window.__GAME_DEBUG__.getSnapshot());
    assert.equal(snap.phase, 'title', 'Initial phase should be title');

    // Screenshot #1: Title Screen (9:16 Portrait)
    const shot1 = join(CAPTURE_DIR, '01_title_portrait.png');
    await pageA.screenshot({ path: shot1 });
    capturedFiles.push(shot1);
    console.log(`Captured: ${shot1}`);

    // Start gameplay via Enter (also provides user gesture for Web Audio unlock)
    await pageA.keyboard.press('Enter');
    snap = await waitUntil(pageA, (s) => s.phase === 'playing', 'phase === playing');

    // Drive forward along Room 1 blue crystal lane (0,1)->(0,0)->(0,-1)
    snap = await waitUntil(
      pageA,
      (s) => s.score > 0 && s.comboCounter >= 2 && s.evolutionProgress > 0 && s.headHex.r <= 0,
      'crystal collection (score > 0, comboCounter >= 2, evolutionProgress > 0)'
    );
    console.log(`Gameplay eating: score=${snap.score}, combo=${snap.comboCounter}, evo=${snap.evolutionProgress.toFixed(3)}, hex=(${snap.headHex.q},${snap.headHex.r})`);

    // Screenshot #2: Gameplay eating crystals
    const shot2 = join(CAPTURE_DIR, '02_gameplay_eating.png');
    await pageA.screenshot({ path: shot2 });
    capturedFiles.push(shot2);
    console.log(`Captured: ${shot2}`);

    // Turn right (NE heading 1) and hold boost (ArrowUp)
    const headingBeforeTurn = snap.heading;
    await pageA.keyboard.press('ArrowRight');
    await pageA.keyboard.down('ArrowUp');

    const boostSnap = await waitUntil(
      pageA,
      (s) => s.heading !== headingBeforeTurn && s.boostEnergy < 0.96,
      'turn input changed heading and boost decreased boostEnergy'
    );
    console.log(`Turning & boosting: heading ${headingBeforeTurn} -> ${boostSnap.heading}, boostEnergy=${boostSnap.boostEnergy.toFixed(3)}`);

    // Screenshot #3: Turning curve with boost
    const shot3 = join(CAPTURE_DIR, '03_turning_curve.png');
    await pageA.screenshot({ path: shot3 });
    capturedFiles.push(shot3);
    console.log(`Captured: ${shot3}`);

    await pageA.keyboard.up('ArrowUp');

    // Verify ytgame audio mute + pause/resume dt clamp + combined audio gate invariant
    await pageA.evaluate(() => window.__YT_MOCK__.setAudioEnabled(false));
    snap = await waitUntil(pageA, (s) => s.audioActive === false, 'audioActive === false after mute');

    await pageA.evaluate(() => window.__YT_MOCK__.triggerPause());
    snap = await waitUntil(
      pageA,
      (s) => s.paused === true && s.phase === 'paused',
      'paused === true and phase === paused'
    );
    const hexAtPause = { ...snap.headHex };
    const scoreAtPause = snap.score;

    // Wait ~320ms while paused and confirm snake did not advance
    await pageA.waitForTimeout(320);
    const stillPausedSnap = await pageA.evaluate(() => window.__GAME_DEBUG__.getSnapshot());
    assert.equal(stillPausedSnap.phase, 'paused', 'Should remain paused during wait');
    assert.deepEqual(stillPausedSnap.headHex, hexAtPause, 'Snake should not move while paused');
    assert.equal(stillPausedSnap.score, scoreAtPause, 'Score should not change while paused');

    // Resume and verify combined audio gate (audioActive MUST stay false) and no dt-spike crash
    await pageA.evaluate(() => window.__YT_MOCK__.triggerResume());
    snap = await waitUntil(
      pageA,
      (s) => s.paused === false && s.phase === 'playing',
      'paused === false and phase === playing after resume'
    );
    assert.equal(
      snap.audioActive,
      false,
      'Combined audio gate invariant: audioActive must remain false on resume when ytgame audio is disabled'
    );

    // Re-enable audio via ytgame SDK
    await pageA.evaluate(() => window.__YT_MOCK__.setAudioEnabled(true));
    await pageA.waitForTimeout(120);
    snap = await pageA.evaluate(() => window.__GAME_DEBUG__.getSnapshot());
    assert.equal(snap.phase, 'playing', 'Snake should still be playing cleanly after resume');

    // Steer straight ahead (boosted) into void edge or purple wall to trigger Game Over
    await pageA.keyboard.down('ArrowUp');
    const gameOverSnap = await waitUntil(
      pageA,
      (s) => s.phase === 'gameover',
      'phase === gameover on wall/void collision',
      5000,
      50
    ).catch(async () => {
      // With safe opening & double-sided edge flips, align straight toward a pillar or locked exit
      for (let i = 0; i < 30; i++) {
        const cur = await pageA.evaluate(() => window.__GAME_DEBUG__.getSnapshot());
        if (cur.phase === 'gameover') return cur;
        if (cur.headHex.q > 0 && cur.heading !== 5) await pageA.keyboard.press('ArrowLeft');
        else if (cur.headHex.q < 0 && cur.heading !== 1) await pageA.keyboard.press('ArrowRight');
        else if (cur.headHex.q === 0 && cur.heading !== 0) await pageA.keyboard.press('ArrowRight');
        await pageA.waitForTimeout(220);
      }
      return waitUntil(
        pageA,
        (s) => s.phase === 'gameover',
        'phase === gameover after intentional steering',
        5000,
        50
      );
    });
    await pageA.keyboard.up('ArrowUp');

    assert.ok(
      gameOverSnap.crashReason === 'wall' ||
        gameOverSnap.crashReason === 'void' ||
        gameOverSnap.crashReason === 'self',
      `Expected valid crashReason, got ${gameOverSnap.crashReason}`
    );

    // Verify ytgame.engagement.sendScore called with integer >= 0
    await pageA.waitForFunction(() => window.__YT_MOCK__.state.sendScoreCalls.length >= 1);
    const ytAfterGameOver = await pageA.evaluate(() => window.__YT_MOCK__.state);
    const lastScoreArg = ytAfterGameOver.sendScoreCalls[ytAfterGameOver.sendScoreCalls.length - 1];
    assert.ok(lastScoreArg && typeof lastScoreArg.value === 'number', 'sendScore should receive { value }');
    assert.ok(Number.isInteger(lastScoreArg.value) && lastScoreArg.value >= 0, `sendScore value must be integer >= 0, got ${lastScoreArg.value}`);
    console.log(`Game Over: crashReason=${gameOverSnap.crashReason}, score=${gameOverSnap.score}, sendScore=${lastScoreArg.value}`);

    // Screenshot #4: Game Over screen (9:16 Portrait)
    const shot4 = join(CAPTURE_DIR, '04_gameover_portrait.png');
    await pageA.screenshot({ path: shot4 });
    capturedFiles.push(shot4);
    console.log(`Captured: ${shot4}`);

    // Restart via Enter and verify clean reset (no instant frame-1 self-crash)
    await pageA.keyboard.press('Enter');
    snap = await waitUntil(pageA, (s) => s.phase === 'playing', 'phase === playing after restart');
    assert.equal(snap.score, 0, 'Restart must reset score to 0');
    assert.equal(snap.multiplier, 1, 'Restart must reset multiplier to 1');
    await pageA.waitForTimeout(380);
    snap = await pageA.evaluate(() => window.__GAME_DEBUG__.getSnapshot());
    assert.equal(snap.phase, 'playing', 'Restarted snake must not crash on frame 1');

    // Regression Check (room-spacing / locked-exit-bridge):
    // Drive straight north along q = 0 before evolutionProgress >= 1; must hit locked bridge
    // at (0, -8) and crash with crashReason === 'void' in Room 1 (never skipping into Room 2).
    await pageA.keyboard.down('ArrowUp');
    const lockedBridgeCrash = await waitUntil(
      pageA,
      (s) => s.phase === 'gameover',
      'regression: straight north along q=0 hits locked bridge / void before Room 2',
      10000,
      40
    );
    await pageA.keyboard.up('ArrowUp');
    assert.equal(lockedBridgeCrash.roomNumber, 1, 'Regression: must remain in Room 1 (not skip into Room 2)');
    assert.ok(lockedBridgeCrash.evolutionProgress < 1, `Regression: expected evolutionProgress < 1, got ${lockedBridgeCrash.evolutionProgress}`);
    assert.equal(lockedBridgeCrash.headHex.q, 0, `Regression: expected headHex.q === 0, got ${lockedBridgeCrash.headHex.q}`);
    assert.equal(lockedBridgeCrash.headHex.r, -8, `Regression: expected locked bridge crash at r === -8, got ${lockedBridgeCrash.headHex.r}`);
    assert.equal(lockedBridgeCrash.crashReason, 'void', `Regression: expected crashReason === 'void', got ${lockedBridgeCrash.crashReason}`);
    console.log(
      `Regression check passed: straight north q=0 crashed at (${lockedBridgeCrash.headHex.q},${lockedBridgeCrash.headHex.r}) ` +
        `reason=${lockedBridgeCrash.crashReason}, room=${lockedBridgeCrash.roomNumber}, evo=${lockedBridgeCrash.evolutionProgress.toFixed(3)}`
    );

    await diagA.assertZeroErrors('Check A (Mocked ytgame 9:16)');
    await contextA.close();

    // =========================================================================
    // CHECK B: Local Fallback (window.ytgame absent) & 16:9 Desktop (1280x720)
    // =========================================================================
    console.log('--- Check B: Local Fallback (no ytgame) in 16:9 Desktop (1280x720) ---');
    const contextB = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      deviceScaleFactor: 1
    });
    const pageB = await contextB.newPage();
    const diagB = await attachDiagnostics(pageB, baseUrl);
    await diagB.installRoute('/* local fallback test: ytgame absent */');

    await pageB.goto(`${baseUrl}/index.html`, { waitUntil: 'domcontentloaded' });
    await pageB.waitForFunction(() => Boolean(window.__GAME_DEBUG__));

    const hasYtGame = await pageB.evaluate(() => typeof window.ytgame !== 'undefined');
    assert.equal(hasYtGame, false, 'window.ytgame should be undefined in local fallback check');

    // Start game via Enter
    await pageB.keyboard.press('Enter');
    await waitUntil(pageB, (s) => s.phase === 'playing', 'desktop phase === playing');

    // Collect crystals then turn left to show curved articulated spine in 16:9 desktop view
    await waitUntil(pageB, (s) => s.score > 0 && s.comboCounter >= 2, 'desktop crystal collection');
    await pageB.keyboard.press('ArrowRight');
    await waitUntil(pageB, (s) => s.heading !== 0, 'desktop turn right');
    await pageB.waitForTimeout(220);

    const shot5 = join(CAPTURE_DIR, '05_gameplay_desktop.png');
    await pageB.screenshot({ path: shot5 });
    capturedFiles.push(shot5);
    console.log(`Captured: ${shot5}`);

    await diagB.assertZeroErrors('Check B (Local fallback 16:9)');
    await contextB.close();

    // =========================================================================
    // CHECK C: Title Menu Navigation, Dome Room, Pause [||] Tap, Audio Gate, Retry Tap
    // =========================================================================
    console.log('--- Check C: Menu Nav, Dome Elevation, Pause Tap, Audio Gate & Retry Tap ---');
    const contextC = await browser.newContext({
      viewport: { width: 450, height: 800 },
      deviceScaleFactor: 1
    });
    const pageC = await contextC.newPage();
    const diagC = await attachDiagnostics(pageC, baseUrl);
    await diagC.installRoute(buildMockYtSdkScript());

    await pageC.goto(`${baseUrl}/index.html`, { waitUntil: 'domcontentloaded' });
    await pageC.waitForFunction(() => Boolean(window.__GAME_DEBUG__));

    snap = await pageC.evaluate(() => window.__GAME_DEBUG__.getSnapshot());
    assert.equal(snap.phase, 'title', 'Check C: Initial phase should be title');

    // 1a. Keyboard menu navigation: ArrowDown -> SELECT ROOM, ArrowRight x3 -> Room 4 (VIOLET DOME)
    await pageC.keyboard.press('ArrowDown');
    await pageC.keyboard.press('ArrowRight');
    await pageC.keyboard.press('ArrowRight');
    await pageC.keyboard.press('ArrowRight');

    // 1b. Open HIGH SCORES subscreen and return via Escape
    await pageC.keyboard.press('ArrowDown');
    await pageC.keyboard.press('Enter');
    await pageC.waitForTimeout(100);
    snap = await pageC.evaluate(() => window.__GAME_DEBUG__.getSnapshot());
    assert.equal(snap.phase, 'title', 'HIGH SCORES subscreen should remain in title phase');
    await pageC.keyboard.press('Escape');
    await pageC.waitForTimeout(80);

    // 1c. Open HOW TO PLAY subscreen and return via Escape
    await pageC.keyboard.press('ArrowDown');
    await pageC.keyboard.press('Enter');
    await pageC.waitForTimeout(100);
    snap = await pageC.evaluate(() => window.__GAME_DEBUG__.getSnapshot());
    assert.equal(snap.phase, 'title', 'HOW TO PLAY subscreen should remain in title phase');
    await pageC.keyboard.press('Escape');
    await pageC.waitForTimeout(80);

    // 1d. Navigate back up to SELECT ROOM (still Room 4: VIOLET DOME) and launch via Enter
    await pageC.keyboard.press('ArrowUp');
    await pageC.keyboard.press('ArrowUp');
    await pageC.keyboard.press('Enter');

    snap = await waitUntil(
      pageC,
      (s) => s.phase === 'playing' && s.roomNumber === 4,
      'Check C: Room 4 (VIOLET DOME) launched in playing phase'
    );
    assert.equal(snap.roomNumber, 4, `Expected roomNumber === 4, got ${snap.roomNumber}`);
    assert.ok(
      typeof snap.elevation === 'number' && snap.elevation > 0,
      `Expected non-zero dome elevation in Room 4, got ${snap.elevation}`
    );

    // Wait briefly for snake to climb dome terrain & collect first crystal
    snap = await waitUntil(
      pageC,
      (s) => s.score > 0 && typeof s.elevation === 'number' && s.elevation > 0.45,
      'Check C: Room 4 dome elevation > 0.45 and crystal eaten'
    );
    console.log(
      `Room 4 dome active: room=${snap.roomNumber}, score=${snap.score}, elevation=${snap.elevation.toFixed(3)}`
    );

    const shot6 = join(CAPTURE_DIR, '06_violet_dome_portrait.png');
    await pageC.screenshot({ path: shot6 });
    capturedFiles.push(shot6);
    console.log(`Captured: ${shot6}`);

    // 2. Tap/click top-right Pause [||] button without triggering an unintended right turn
    const widthC = 450;
    const heightC = 800;
    const minDimC = Math.min(widthC, heightC);
    const padXC = Math.max(12, Math.round(widthC * 0.032));
    const topYC = Math.max(14, Math.round(heightC * 0.032));
    const scoreHC = Math.max(22, Math.min(40, Math.round(minDimC * 0.068)));
    const multHC = Math.max(16, Math.round(scoreHC * 0.68));
    const btnSizeC = Math.max(24, Math.min(34, Math.round(minDimC * 0.056)));
    const pauseClickX = widthC - padXC - btnSizeC * 0.5;
    const pauseClickY = topYC + 2 + btnSizeC * 0.5;

    const headingBeforePause = snap.heading;
    await pageC.mouse.click(pauseClickX, pauseClickY);
    snap = await waitUntil(
      pageC,
      (s) => s.phase === 'paused' && s.paused === true,
      'Check C: Pause [||] button tap paused gameplay'
    );
    assert.equal(
      snap.heading,
      headingBeforePause,
      `Pause [||] tap must not trigger unintended turn (expected heading ${headingBeforePause}, got ${snap.heading})`
    );
    await pageC.waitForTimeout(220);
    snap = await pageC.evaluate(() => window.__GAME_DEBUG__.getSnapshot());
    assert.equal(snap.phase, 'paused', 'Check C: Should remain paused before resume tap');

    // Resume via tap on center overlay and verify no unintended turn
    await pageC.mouse.click(widthC * 0.5, heightC * 0.5);
    snap = await waitUntil(
      pageC,
      (s) => s.phase === 'playing' && s.paused === false,
      'Check C: Tap resumed gameplay cleanly'
    );
    assert.equal(
      snap.heading,
      headingBeforePause,
      `Resume tap must not trigger unintended turn (expected heading ${headingBeforePause}, got ${snap.heading})`
    );

    // 3. SDK onPause -> onResume while audioEnabled === false keeps audioActive === false
    await pageC.evaluate(() => window.__YT_MOCK__.setAudioEnabled(false));
    snap = await waitUntil(pageC, (s) => s.audioActive === false, 'Check C: audioActive === false');
    await pageC.evaluate(() => window.__YT_MOCK__.triggerPause());
    await waitUntil(pageC, (s) => s.phase === 'paused' && s.paused === true, 'Check C: SDK onPause paused');
    await pageC.evaluate(() => window.__YT_MOCK__.triggerResume());
    snap = await waitUntil(
      pageC,
      (s) => s.phase === 'playing' && s.paused === false,
      'Check C: SDK onResume resumed'
    );
    await pageC.waitForTimeout(100);
    snap = await pageC.evaluate(() => window.__GAME_DEBUG__.getSnapshot());
    assert.equal(
      snap.audioActive,
      false,
      'Check C: SDK onPause -> onResume with audioEnabled === false must keep audioActive === false'
    );

    // 4. Trigger Game Over and tap Retry CTA to verify clean reset (score === 0, multiplier === 1, playing)
    await pageC.keyboard.down('ArrowUp');
    await waitUntil(pageC, (s) => s.phase === 'gameover', 'Check C: Game Over reached', 12000, 50);
    await pageC.keyboard.up('ArrowUp');

    await pageC.mouse.click(widthC * 0.5, heightC * 0.84);
    snap = await waitUntil(pageC, (s) => s.phase === 'playing', 'Check C: Tap Retry resumed playing');
    assert.equal(snap.score, 0, `Check C: Tap Retry must reset score to 0, got ${snap.score}`);
    assert.equal(snap.multiplier, 1, `Check C: Tap Retry must reset multiplier to 1, got ${snap.multiplier}`);
    assert.equal(snap.roomNumber, 4, `Check C: Tap Retry preserves selected start room 4, got ${snap.roomNumber}`);
    await pageC.waitForTimeout(300);
    snap = await pageC.evaluate(() => window.__GAME_DEBUG__.getSnapshot());
    assert.equal(snap.phase, 'playing', 'Check C: Retried run must not crash on frame 1');

    await diagC.assertZeroErrors('Check C (Menu, Dome, Pause Tap, Audio Gate, Retry)');
    await contextC.close();

    console.log('\nPASS: All E2E browser checks (Check A + Check B + Check C) succeeded with zero errors!');
    console.log('Captured screenshots:');
    for (const f of capturedFiles) {
      console.log(`  - ${f}`);
    }
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    await new Promise((res) => server.close(() => res()));
  }
}

run().catch((err) => {
  console.error('\nE2E TEST FAILED:', err);
  process.exit(1);
});
