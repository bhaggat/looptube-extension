// Generates Chrome Web Store promotional tiles & screenshots using the real built extension in Chromium.
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { logoSvg } from './brand.mjs';

const root = resolve(import.meta.dirname, '..');
const dist = resolve(root, 'dist');
const out = resolve(root, 'store-assets');
const shots = resolve(out, 'screenshots');
mkdirSync(shots, { recursive: true });

if (!existsSync(resolve(dist, 'manifest.json'))) {
  console.log('dist/ missing — building extension first...');
  execSync('npm run build', { cwd: root, stdio: 'inherit' });
}

const TEST_VIDEO = readFileSync(resolve(root, 'e2e/test-video.webm'));
const TEST_VIDEO_B64 = TEST_VIDEO.toString('base64');
const ICON_128_B64 = readFileSync(resolve(root, 'public/icons/icon-128.png')).toString('base64');
const ICON_32_B64 = readFileSync(resolve(root, 'public/icons/icon-32.png')).toString('base64');

function thumbSvg(title, accent, bars) {
  const barRects = bars
    .map(
      (h, idx) =>
        `<rect x="${18 + idx * 14}" y="${138 - h}" width="8" height="${h}" rx="3" fill="${idx % 3 === 0 ? accent : 'rgba(255,255,255,0.28)'}"/>`,
    )
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180" viewBox="0 0 320 180">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#191b24"/>
        <stop offset="1" stop-color="#0d0e14"/>
      </linearGradient>
    </defs>
    <rect width="320" height="180" fill="url(#bg)"/>
    <circle cx="264" cy="44" r="54" fill="${accent}" opacity="0.18"/>
    ${barRects}
    <rect x="18" y="20" width="84" height="22" rx="11" fill="${accent}" opacity="0.22" stroke="${accent}" stroke-opacity="0.55"/>
    <text x="60" y="35" text-anchor="middle" fill="#fff" font-family="system-ui,sans-serif" font-size="11" font-weight="700">${title}</text>
  </svg>`;
}

const THUMBS = {
  guitarSolo01: thumbSvg('A–B SOLO', '#FF3B30', [26, 44, 62, 48, 76, 88, 66, 94, 72, 54, 80, 62, 44, 70, 52, 38, 60, 44, 30]),
  jazzChords04: thumbSvg('JAZZ II-V-I', '#FF7A33', [30, 52, 38, 66, 48, 74, 58, 42, 68, 82, 56, 44, 64, 50, 72, 46, 36, 54, 40]),
  bachPrelude02: thumbSvg('PRELUDE C', '#F59E0B', [48, 60, 72, 56, 68, 84, 74, 62, 50, 76, 86, 68, 54, 46, 62, 70, 58, 42, 34]),
  spanishStudy03: thumbSvg('SPANISH', '#10B981', [22, 38, 56, 70, 54, 42, 68, 82, 64, 48, 74, 58, 40, 62, 46, 32, 52, 38, 28]),
  loFiBeats05: thumbSvg('LO-FI 85BPM', '#60A5FA', [36, 44, 52, 40, 60, 54, 48, 66, 58, 44, 52, 64, 48, 38, 56, 46, 36, 48, 32]),
};

function watchPageHtml({ videoTitle, channelName, viewsText, initialTime = 22 }) {
  const waveformBars = Array.from({ length: 30 }, (_, i) => {
    const h = 24 + Math.round(Math.abs(Math.sin(i * 0.5) * 68 + Math.cos(i * 0.85) * 28));
    const inLoop = i >= 6 && i <= 19;
    return `<div style="width:9px;height:${h}px;border-radius:5px;background:${inLoop ? 'linear-gradient(180deg,#ff6b4a,#ff3b30)' : 'rgba(255,255,255,0.16)'};"></div>`;
  }).join('');

  return `<!doctype html>
<html>
<head>
  <meta charset="UTF-8" />
  <title>${videoTitle} - YouTube</title>
  <style>
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      width: 100%;
      height: 100%;
      background: #0f0f0f;
      color: #f1f1f1;
      font-family: "Roboto", -apple-system, BlinkMacSystemFont, sans-serif;
      overflow: hidden;
    }
    .yt-topbar {
      height: 46px;
      padding: 0 20px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-bottom: 1px solid rgba(255,255,255,0.08);
      background: #0f0f0f;
    }
    .yt-logo {
      display: flex;
      align-items: center;
      gap: 7px;
      font-weight: 700;
      font-size: 16px;
      letter-spacing: -0.02em;
      color: #fff;
    }
    .yt-play-mark {
      width: 26px;
      height: 18px;
      border-radius: 5px;
      background: #ff0000;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    .yt-search {
      width: 370px;
      height: 30px;
      border-radius: 999px;
      border: 1px solid rgba(255,255,255,0.16);
      background: #121212;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 14px;
      color: #888;
      font-size: 12.5px;
    }
    .yt-avatar {
      width: 28px;
      height: 28px;
      border-radius: 999px;
      background: linear-gradient(135deg, #ff3b30, #ff7a33);
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 700;
      font-size: 11px;
      color: #fff;
    }
    .yt-layout {
      display: grid;
      grid-template-columns: 840px 1fr;
      gap: 18px;
      padding: 14px 20px 14px;
      height: calc(100% - 46px);
    }
    #movie_player {
      position: relative;
      width: 840px;
      height: 506px;
      border-radius: 12px;
      overflow: hidden;
      background: #07080d;
      box-shadow: 0 12px 36px rgba(0,0,0,0.5);
    }
    .stage-bg {
      position: absolute;
      inset: 0;
      background:
        radial-gradient(circle at 72% 32%, rgba(255, 78, 50, 0.24), transparent 52%),
        radial-gradient(circle at 26% 74%, rgba(255, 138, 60, 0.14), transparent 50%),
        linear-gradient(160deg, #161822 0%, #0b0c12 100%);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 28px 36px 56px;
      transition: padding-left 0.15s ease;
    }
    body.has-overlay .stage-bg {
      padding-left: 368px;
    }
    .stage-chip {
      font-size: 10.5px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #ff9f8e;
      background: rgba(255, 59, 48, 0.14);
      border: 1px solid rgba(255, 59, 48, 0.35);
      padding: 4px 11px;
      border-radius: 999px;
      margin-bottom: 12px;
    }
    .stage-title {
      font-size: 22px;
      font-weight: 700;
      color: #ffffff;
      margin-bottom: 6px;
      text-align: center;
      line-height: 1.2;
    }
    .stage-sub {
      font-size: 13px;
      color: #9ca3af;
      margin-bottom: 22px;
      text-align: center;
    }
    .stage-wave {
      display: flex;
      align-items: center;
      gap: 6px;
      height: 112px;
      padding: 0 16px;
      border-radius: 14px;
      background: rgba(255,255,255,0.03);
      border: 1px solid rgba(255,255,255,0.08);
    }
    video.html5-main-video {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      opacity: 0.01;
      pointer-events: none;
    }
    .ytp-chrome-bottom {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      padding: 0 12px 6px;
      background: linear-gradient(transparent, rgba(0, 0, 0, 0.85) 55%);
      z-index: 20;
    }
    .ytp-progress-bar {
      position: relative;
      width: 100%;
      height: 5px;
      background: rgba(255, 255, 255, 0.24);
      border-radius: 999px;
      margin-bottom: 6px;
    }
    .ytp-play-progress {
      position: absolute;
      top: 0;
      left: 0;
      height: 100%;
      width: ${(initialTime / 60) * 100}%;
      background: #ff0033;
      border-radius: 999px;
    }
    .ytp-scrubber {
      position: absolute;
      top: 50%;
      left: ${(initialTime / 60) * 100}%;
      transform: translate(-50%, -50%);
      width: 12px;
      height: 12px;
      border-radius: 50%;
      background: #ff0033;
      box-shadow: 0 0 0 2px rgba(0,0,0,0.4);
    }
    .ytp-chrome-controls {
      display: flex;
      align-items: center;
      justify-content: space-between;
      height: 36px;
    }
    .ytp-left-controls, .ytp-right-controls {
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .ytp-button {
      background: transparent;
      border: none;
      color: rgba(255,255,255,0.92);
      height: 34px;
      min-width: 34px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      padding: 0 6px;
    }
    .ytp-time-display {
      font-size: 12px;
      color: #ddd;
      margin-left: 6px;
      font-variant-numeric: tabular-nums;
    }
    h1.ytd-watch-metadata {
      margin: 10px 0 4px;
      font-size: 16.5px;
      font-weight: 700;
      color: #fff;
    }
    .yt-channel-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      color: #aaa;
      font-size: 11.5px;
    }
    .yt-channel-left {
      display: flex;
      align-items: center;
      gap: 9px;
    }
    .yt-ch-dot {
      width: 28px;
      height: 28px;
      border-radius: 50%;
      background: #27272f;
      display: flex;
      align-items: center;
      justify-content: center;
      color: #fff;
      font-weight: 700;
      font-size: 11px;
    }
    .yt-side {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .yt-side-title {
      font-size: 11.5px;
      font-weight: 700;
      color: #aaa;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      margin-bottom: 2px;
    }
    .yt-side-card {
      display: flex;
      gap: 10px;
      align-items: flex-start;
    }
    .yt-side-thumb {
      width: 124px;
      height: 70px;
      border-radius: 8px;
      background: #1c1d26;
      flex-shrink: 0;
      overflow: hidden;
      border: 1px solid rgba(255,255,255,0.08);
    }
    .yt-side-meta h4 {
      margin: 0 0 4px;
      font-size: 12px;
      font-weight: 600;
      color: #f1f1f1;
      line-height: 1.3;
    }
    .yt-side-meta span {
      font-size: 11px;
      color: #9ca3af;
    }
  </style>
</head>
<body>
  <header class="yt-topbar">
    <div class="yt-logo">
      <span class="yt-play-mark">
        <svg width="10" height="10" viewBox="0 0 12 12" fill="#fff"><polygon points="3,2 10,6 3,10"/></svg>
      </span>
      <span>YouTube</span>
    </div>
    <div class="yt-search">
      <span>acoustic fingerstyle guitar practice</span>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
    </div>
    <div class="yt-avatar">DB</div>
  </header>

  <div class="yt-layout">
    <div>
      <div id="movie_player">
        <div class="stage-bg">
          <div class="stage-chip">Fingerstyle Guitar · 92 BPM · Capo II</div>
          <div class="stage-title">Acoustic Chorus Riff &amp; Arpeggio Drill</div>
          <div class="stage-sub">Bar 9 – Bar 24 · Practice Loop Segment (0:12 – 0:38)</div>
          <div class="stage-wave">${waveformBars}</div>
        </div>
        <video class="html5-main-video" src="data:video/webm;base64,${TEST_VIDEO_B64}" preload="auto" muted></video>
        <div class="ytp-chrome-bottom">
          <div class="ytp-progress-bar">
            <div class="ytp-play-progress"></div>
            <div class="ytp-scrubber"></div>
          </div>
          <div class="ytp-chrome-controls">
            <div class="ytp-left-controls">
              <button class="ytp-button" aria-label="Pause">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="#fff"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>
              </button>
              <button class="ytp-button" aria-label="Next">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="#fff"><polygon points="5,4 15,12 5,20"/><rect x="17" y="5" width="2.5" height="14"/></svg>
              </button>
              <button class="ytp-button" aria-label="Volume">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="#fff"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/></svg>
              </button>
              <span class="ytp-time-display">0:${String(initialTime).padStart(2, '0')} / 1:00</span>
            </div>
            <div class="ytp-right-controls">
              <button class="ytp-button" aria-label="Subtitles">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 15h4M15 15h2M7 11h2M13 11h4"/></svg>
              </button>
              <button class="ytp-button" aria-label="Settings">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3"/></svg>
              </button>
              <button class="ytp-button" aria-label="Fullscreen">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/></svg>
              </button>
            </div>
          </div>
        </div>
      </div>

      <h1 class="ytd-watch-metadata"><yt-formatted-string>${videoTitle}</yt-formatted-string></h1>
      <div class="yt-channel-row">
        <div class="yt-channel-left">
          <div class="yt-ch-dot">SP</div>
          <div>
            <span style="color:#fff;font-weight:600;margin-right:8px;">${channelName}</span>
            <span>${viewsText}</span>
          </div>
        </div>
      </div>
    </div>

    <aside class="yt-side">
      <div class="yt-side-title">Up next</div>
      <div class="yt-side-card">
        <div class="yt-side-thumb"><img src="https://i.ytimg.com/vi/jazzChords04/mqdefault.jpg" style="width:100%;height:100%;object-fit:cover;" alt=""/></div>
        <div class="yt-side-meta"><h4>Jazz Chord Voicings — Lesson 4</h4><span>Harmony Lab · 84K views</span></div>
      </div>
      <div class="yt-side-card">
        <div class="yt-side-thumb"><img src="https://i.ytimg.com/vi/bachPrelude02/mqdefault.jpg" style="width:100%;height:100%;object-fit:cover;" alt=""/></div>
        <div class="yt-side-meta"><h4>Bach Prelude in C — Slow Tempo</h4><span>Classical Strings · 210K views</span></div>
      </div>
      <div class="yt-side-card">
        <div class="yt-side-thumb"><img src="https://i.ytimg.com/vi/spanishStudy03/mqdefault.jpg" style="width:100%;height:100%;object-fit:cover;" alt=""/></div>
        <div class="yt-side-meta"><h4>Spanish Etude in E Minor</h4><span>Acoustic Session · 53K views</span></div>
      </div>
      <div class="yt-side-card">
        <div class="yt-side-thumb"><img src="https://i.ytimg.com/vi/loFiBeats05/mqdefault.jpg" style="width:100%;height:100%;object-fit:cover;" alt=""/></div>
        <div class="yt-side-meta"><h4>Lo-Fi Practice Groove (85 BPM)</h4><span>Metronome Beats · 119K views</span></div>
      </div>
    </aside>
  </div>

  <script>
    window.__setMockTime = async (t) => {
      const v = document.querySelector('video.html5-main-video');
      await new Promise((resolve) => {
        v.addEventListener('seeked', resolve, { once: true });
        v.currentTime = t;
      });
      const pct = Math.max(0, Math.min(100, (t / 60) * 100));
      const fill = document.querySelector('.ytp-play-progress');
      const scrub = document.querySelector('.ytp-scrubber');
      const disp = document.querySelector('.ytp-time-display');
      if (fill) fill.style.width = pct + '%';
      if (scrub) scrub.style.left = pct + '%';
      if (disp) disp.textContent = '0:' + String(Math.floor(t)).padStart(2, '0') + ' / 1:00';
      v.dispatchEvent(new Event('timeupdate'));
    };
  </script>
</body>
</html>`;
}

function buildShowcaseFrame({ stepPill, title, subtitle, badgeText, badgeColor, pageShotB64, popupShotB64 }) {
  const badgeHtml = badgeText
    ? `<span style="position:absolute;right:-6px;bottom:-5px;background:${badgeColor};color:#fff;font-size:9px;font-weight:800;line-height:1;padding:2px 4px;border-radius:4px;border:1.5px solid #1c1d24;letter-spacing:-0.02em;">${badgeText}</span>`
    : '';

  const popupHtml = popupShotB64
    ? `<div style="position:absolute;top:10px;right:16px;z-index:40;">
        <div style="width:380px;border-radius:12px;overflow:hidden;border:1px solid rgba(255,255,255,0.22);box-shadow:0 24px 60px rgba(0,0,0,0.82), 0 0 0 1px rgba(255,59,48,0.28);background:#141418;">
          <img src="data:image/png;base64,${popupShotB64}" style="display:block;width:380px;height:auto;" />
        </div>
      </div>`
    : '';

  return `<!doctype html>
<html>
<head>
  <meta charset="UTF-8" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      width: 1280px;
      height: 800px;
      overflow: hidden;
      font-family: -apple-system, BlinkMacSystemFont, "Inter", "Roboto", sans-serif;
      background:
        radial-gradient(circle at 14% 8%, rgba(255, 59, 48, 0.22), transparent 42%),
        radial-gradient(circle at 86% 14%, rgba(255, 122, 51, 0.14), transparent 38%),
        #0b0c10;
      color: #fff;
      padding: 20px 36px 22px;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .top-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 20px;
      height: 76px;
      flex-shrink: 0;
    }
    .head-left {
      display: flex;
      align-items: center;
      gap: 16px;
      min-width: 0;
    }
    .step-pill {
      display: inline-block;
      padding: 4px 10px;
      border-radius: 999px;
      background: rgba(255, 59, 48, 0.16);
      border: 1px solid rgba(255, 59, 48, 0.45);
      color: #ff8c85;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.05em;
      text-transform: uppercase;
      margin-bottom: 5px;
    }
    h1 {
      font-size: 25px;
      font-weight: 800;
      letter-spacing: -0.02em;
      line-height: 1.15;
      color: #ffffff;
    }
    .sub {
      font-size: 13.5px;
      color: #b4bac6;
      margin-top: 3px;
    }
    .browser-shell {
      position: relative;
      height: 668px;
      border-radius: 14px;
      overflow: hidden;
      border: 1px solid rgba(255, 255, 255, 0.16);
      box-shadow: 0 26px 70px rgba(0, 0, 0, 0.72);
      background: #0f0f0f;
      display: flex;
      flex-direction: column;
    }
    .chrome-bar {
      height: 40px;
      background: #1c1d24;
      border-bottom: 1px solid rgba(255,255,255,0.09);
      padding: 0 14px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      flex-shrink: 0;
    }
    .traffic {
      display: flex;
      gap: 7px;
      align-items: center;
    }
    .dot { width: 10px; height: 10px; border-radius: 50%; }
    .omnibox {
      flex: 1;
      max-width: 640px;
      height: 26px;
      border-radius: 999px;
      background: #111218;
      border: 1px solid rgba(255,255,255,0.09);
      display: flex;
      align-items: center;
      padding: 0 12px;
      font-size: 12px;
      color: #9ca3af;
      gap: 8px;
    }
    .toolbar-ext {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .ext-icon-btn {
      position: relative;
      width: 26px;
      height: 26px;
      border-radius: 6px;
      background: rgba(255,255,255,0.09);
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    .viewport-wrap {
      position: relative;
      width: 1206px;
      height: 626px;
      overflow: hidden;
      background: #0f0f0f;
    }
    .viewport-img {
      width: 1206px;
      height: 626px;
      display: block;
    }
  </style>
</head>
<body>
  <div class="top-head">
    <div class="head-left">
      <img src="data:image/png;base64,${ICON_128_B64}" width="48" height="48" style="border-radius:12px;flex-shrink:0;" />
      <div>
        <div class="step-pill">${stepPill}</div>
        <h1>${title}</h1>
        <p class="sub">${subtitle}</p>
      </div>
    </div>
  </div>

  <div class="browser-shell">
    <div class="chrome-bar">
      <div class="traffic">
        <span class="dot" style="background:#ff5f57;"></span>
        <span class="dot" style="background:#febc2e;"></span>
        <span class="dot" style="background:#28c840;"></span>
      </div>
      <div class="omnibox">
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#9ca3af" stroke-width="2.2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
        <span>youtube.com/watch?v=guitarSolo01</span>
      </div>
      <div class="toolbar-ext">
        <div class="ext-icon-btn" title="LoopTube extension">
          <img src="data:image/png;base64,${ICON_32_B64}" width="18" height="18" style="border-radius:4px;" />
          ${badgeHtml}
        </div>
      </div>
    </div>
    <div class="viewport-wrap">
      <img class="viewport-img" src="data:image/png;base64,${pageShotB64}" />
      ${popupHtml}
    </div>
  </div>
</body>
</html>`;
}

const profileDir = mkdtempSync(join(tmpdir(), 'looptube-assets-'));

try {
  const ctx = await chromium.launchPersistentContext(profileDir, {
    channel: 'chromium',
    headless: true,
    deviceScaleFactor: 2,
    args: [
      `--disable-extensions-except=${dist}`,
      `--load-extension=${dist}`,
      '--autoplay-policy=no-user-gesture-required',
    ],
  });

  const sw = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker'));
  const extId = new URL(sw.url()).host;
  const helper = await ctx.newPage();
  await helper.goto(`chrome-extension://${extId}/popup.html`);

  await ctx.route('https://i.ytimg.com/vi/*/mqdefault.jpg', (route) => {
    const match = route.request().url().match(/\/vi\/([^/]+)\//);
    const key = match?.[1] && THUMBS[match[1]] ? match[1] : 'guitarSolo01';
    return route.fulfill({
      status: 200,
      contentType: 'image/svg+xml',
      body: THUMBS[key],
    });
  });

  await ctx.route('https://www.youtube.com/watch*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: watchPageHtml({
        videoTitle: 'Acoustic Fingerstyle Guitar Solo — Practice Session',
        channelName: 'Studio Practice',
        viewsText: '128K views · 2 weeks ago',
        initialTime: 22,
      }),
    }),
  );

  const ytPage = await ctx.newPage();
  await ytPage.setViewportSize({ width: 1206, height: 626 });
  await ytPage.goto('https://www.youtube.com/watch?v=guitarSolo01');

  const ytTabId = await helper.evaluate(async () => {
    const tabs = await chrome.tabs.query({ url: 'https://www.youtube.com/*' });
    return tabs[0]?.id;
  });

  const getBadge = async () =>
    helper.evaluate(async (tid) => {
      const text = await chrome.action.getBadgeText({ tabId: tid });
      return text;
    }, ytTabId);

  const snapYt = async () => {
    await ytPage.evaluate(() => window.scrollTo(0, 0));
    await ytPage.waitForTimeout(120);
    return (await ytPage.screenshot()).toString('base64');
  };

  const playerBtn = ytPage.getByTestId('looptube-player-btn');
  await playerBtn.waitFor({ state: 'visible' });

  // Shot 1: In-player button + LoopOverlay (Full video, Infinite, Active · ∞)
  await playerBtn.click();
  const overlay = ytPage.getByTestId('looptube-overlay');
  await overlay.waitFor({ state: 'visible' });
  await ytPage.evaluate(() => document.body.classList.add('has-overlay'));
  await ytPage.getByTestId('looptube-toggle-btn').click();
  await ytPage.waitForTimeout(150);
  const badge1 = await getBadge();
  const shot1PageB64 = await snapYt();

  // Shot 2: Visual A-B section markers on progress bar + Custom range overlay
  await overlay.getByRole('button', { name: 'Custom range' }).click();
  await overlay.getByLabel('Start time').fill('0:12');
  await overlay.getByLabel('Start time').press('Enter');
  await overlay.getByLabel('End time').fill('0:38');
  await overlay.getByLabel('End time').press('Enter');
  await ytPage.evaluate(() => window.__setMockTime(22));
  await ytPage.locator('[data-testid="looptube-body"]').evaluate((el) => {
    el.scrollTop = 0;
  });
  await ytPage.waitForTimeout(150);
  const badge2 = await getBadge();
  const shot2PageB64 = await snapYt();

  // Shot 3: N Times (5x), live repeat 2/5, 0.75x speed, and live HUD toast (Full video so every control is visible at once)
  await overlay.getByRole('button', { name: 'Full video' }).click();
  await overlay.getByRole('button', { name: 'N Times' }).click();
  await overlay.getByRole('spinbutton', { name: 'Repeat count' }).fill('5');
  await overlay.getByRole('button', { name: '0.75×' }).click();
  await overlay.getByRole('button', { name: /Save loop/i }).click();
  await ytPage.evaluate(() => window.__setMockTime(59.9));
  await ytPage.waitForTimeout(150);
  await ytPage.evaluate(() => window.__setMockTime(20));
  await ytPage.keyboard.press('Alt+ArrowRight');
  await ytPage.keyboard.press('Alt+ArrowLeft');
  await ytPage.locator('[data-testid="looptube-body"]').evaluate((el) => {
    el.scrollTop = 0;
  });
  await ytPage.waitForTimeout(150);
  const badge3 = await getBadge();
  const shot3PageB64 = await snapYt();

  // Re-apply A-B section (0:12-0:38) for Shot 4 background & wait for toast to clear cleanly
  await overlay.getByRole('button', { name: 'Custom range' }).click();
  await overlay.getByLabel('Start time').fill('0:12');
  await overlay.getByLabel('Start time').press('Enter');
  await overlay.getByLabel('End time').fill('0:38');
  await overlay.getByLabel('End time').press('Enter');
  await overlay.getByRole('button', { name: /Save loop/i }).click();
  await overlay.getByLabel('Close LoopTube panel').click();
  await ytPage.evaluate(() => document.body.classList.remove('has-overlay'));
  await ytPage.waitForTimeout(3200);
  const badge4 = await getBadge();
  const shot4BgB64 = await snapYt();

  await helper.evaluate(async () => {
    const existingRes = await chrome.storage.local.get('yt_loop_recent_v1');
    const current = Array.isArray(existingRes.yt_loop_recent_v1) ? existingRes.yt_loop_recent_v1 : [];
    const seeded = [
      ...current,
      {
        videoId: 'jazzChords04',
        title: 'Jazz Chord Voicings — Lesson 4',
        summary: '0:45–1:18 · ∞ · 0.75×',
        updatedAt: Date.now() - 60_000,
      },
      {
        videoId: 'bachPrelude02',
        title: 'Bach Prelude in C — Slow Tempo',
        summary: '0:08–0:32 · 10× · 0.5×',
        updatedAt: Date.now() - 120_000,
      },
      {
        videoId: 'spanishStudy03',
        title: 'Spanish Etude in E Minor',
        summary: '0:15–0:44 · ∞',
        updatedAt: Date.now() - 180_000,
      },
      {
        videoId: 'loFiBeats05',
        title: 'Lo-Fi Practice Groove (85 BPM)',
        summary: 'Full video · ∞',
        updatedAt: Date.now() - 240_000,
      },
    ];
    await chrome.storage.local.set({
      yt_loop_recent_v1: seeded,
      yt_loop_pinned_v1: ['jazzChords04', 'bachPrelude02'],
    });
  });

  const popupPage = await ctx.newPage();
  await popupPage.setViewportSize({ width: 380, height: 550 });
  await popupPage.addInitScript((targetTabId) => {
    const origQuery = chrome.tabs.query.bind(chrome.tabs);
    chrome.tabs.query = (async (queryInfo) => {
      if (queryInfo?.active && queryInfo?.currentWindow) {
        return [{ id: targetTabId }];
      }
      return origQuery(queryInfo);
    });
  }, ytTabId);
  await popupPage.goto(`chrome-extension://${extId}/popup.html`);
  await popupPage.getByTestId('looptube-pinned-section').waitFor({ state: 'visible' });
  await popupPage.waitForTimeout(250);
  const hoverRow = popupPage.getByTestId('looptube-saved-list').locator('.pp-recent-item', { hasText: 'Spanish Etude' });
  await hoverRow.hover();
  await popupPage.waitForTimeout(120);
  const popupMainB64 = (await popupPage.screenshot()).toString('base64');

  // Shot 5: Popup Settings view (Keyboard shortcuts + Clear all history) + player HUD toast (Infinite ON)
  await popupPage.getByRole('button', { name: 'Settings' }).click();
  await popupPage.getByText('Keyboard shortcuts').waitFor({ state: 'visible' });
  await popupPage.waitForTimeout(150);
  const popupSettingsB64 = (await popupPage.screenshot()).toString('base64');

  await ytPage.keyboard.press('Alt+BracketLeft');
  await ytPage.waitForTimeout(150);
  const badge5 = await getBadge();
  const shot5BgB64 = await snapYt();

  await ctx.close();

  // Separate non-persistent browser for 1x crisp rendering of arbitrary dimensions (440x280, 1280x800, 1400x560)
  const browser = await chromium.launch();
  const composer = await browser.newPage({ deviceScaleFactor: 1 });

  async function renderToFile(html, width, height, file) {
    await composer.setViewportSize({ width, height });
    await composer.setContent(html, { waitUntil: 'load' });
    await composer.screenshot({ path: file });
  }

  const frames = [
    {
      file: '01-in-player-overlay.png',
      stepPill: '1 · In-Player Loop Panel',
      title: 'One-click loop controls right inside YouTube',
      subtitle: 'Click the Loop button in YouTube’s control bar (or press Alt+Shift+L) to start looping without leaving your video.',
      badgeText: badge1 || 'ON',
      badgeColor: '#FF3B30',
      pageShotB64: shot1PageB64,
    },
    {
      file: '02-ab-timeline-markers.png',
      stepPill: '2 · Visual A–B Section Loop',
      title: 'Drag A & B markers directly on the progress bar',
      subtitle: 'Highlight any chorus, solo, or lesson segment. Capture timestamps live with Set A/B here or nudge by 0.5s.',
      badgeText: badge2 || 'ON',
      badgeColor: '#FF3B30',
      pageShotB64: shot2PageB64,
    },
    {
      file: '03-repeat-counter-and-speed.png',
      stepPill: '3 · Repeat Count & Speed',
      title: 'Loop 1–999 times with live counter & 0.25×–2× speed',
      subtitle: 'Track active repeats (2/5) right in the player bar and practice at slow or fast tempos with one-tap presets.',
      badgeText: badge3 || '2/5',
      badgeColor: '#FF3B30',
      pageShotB64: shot3PageB64,
    },
    {
      file: '04-saved-loops-memory.png',
      stepPill: '4 · Saved Loops & Pinned Favorites',
      title: 'Per-video saved loops & pinned favorites in your toolbar',
      subtitle: 'Reopen any video with its saved A–B loop and auto-start ready. Pin up to 2 favorites and jump back in one click.',
      badgeText: badge4 || '2/5',
      badgeColor: '#FF3B30',
      pageShotB64: shot4BgB64,
      popupShotB64: popupMainB64,
    },
    {
      file: '05-toolbar-badge-popup.png',
      stepPill: '5 · Keyboard Shortcuts & Privacy',
      title: 'Instant keyboard shortcuts & 100% local privacy',
      subtitle: 'Toggle loops, mark A & B points, and clear saved data anytime. No accounts, no tracking, no external servers.',
      badgeText: badge5 || '2/5',
      badgeColor: '#FF3B30',
      pageShotB64: shot5BgB64,
      popupShotB64: popupSettingsB64,
    },
  ];

  for (const frame of frames) {
    await renderToFile(buildShowcaseFrame(frame), 1280, 800, resolve(shots, frame.file));
  }

  // Small Promo Tile 440x280
  await renderToFile(
    `<!doctype html><html><head><meta charset="UTF-8"/><style>
      *{box-sizing:border-box;margin:0;padding:0;}
      body{
        width:440px;height:280px;overflow:hidden;
        font-family:-apple-system,BlinkMacSystemFont,"Inter","Roboto",sans-serif;
        background:radial-gradient(circle at 22% 18%, rgba(255,59,48,0.28), transparent 55%),
                   radial-gradient(circle at 85% 85%, rgba(255,122,51,0.18), transparent 50%),
                   #111218;
        color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px;text-align:center;
      }
      .bar{width:250px;height:6px;border-radius:999px;background:rgba(255,255,255,0.16);position:relative;margin-top:18px;}
      .fill{position:absolute;left:22%;width:44%;height:100%;border-radius:999px;background:linear-gradient(90deg,#ff3b30,#ff7a33);}
      .mark{position:absolute;top:-13px;font-size:10px;color:#ff6b4a;font-weight:800;transform:translateX(-50%);}
    </style></head><body>
      ${logoSvg({ size: 74 })}
      <h1 style="font-size:28px;font-weight:800;margin-top:12px;letter-spacing:-0.02em;">LoopTube</h1>
      <p style="font-size:14px;color:#cbd5e1;margin-top:4px;">Loop YouTube videos &amp; A–B sections</p>
      <div class="bar">
        <div class="fill"></div>
        <span class="mark" style="left:22%;">A</span>
        <span class="mark" style="left:66%;">B</span>
      </div>
    </body></html>`,
    440,
    280,
    resolve(out, 'promo-small-440x280.png'),
  );

  // Marquee Tile 1400x560 featuring real extension UI captures
  await renderToFile(
    `<!doctype html><html><head><meta charset="UTF-8"/><style>
      *{box-sizing:border-box;margin:0;padding:0;}
      body{
        width:1400px;height:560px;overflow:hidden;
        font-family:-apple-system,BlinkMacSystemFont,"Inter","Roboto",sans-serif;
        background:radial-gradient(circle at 18% 20%, rgba(255,59,48,0.24), transparent 48%),
                   radial-gradient(circle at 82% 80%, rgba(255,122,51,0.16), transparent 46%),
                   #0d0e14;
        color:#fff;display:flex;align-items:center;justify-content:space-between;padding:44px 56px;gap:44px;
      }
      .left{max-width:600px;}
      .pill{
        display:inline-flex;align-items:center;gap:8px;padding:6px 14px;border-radius:999px;
        background:rgba(255,59,48,0.16);border:1px solid rgba(255,59,48,0.45);
        color:#ff8c85;font-size:13px;font-weight:700;margin-bottom:18px;
      }
      h1{font-size:44px;font-weight:800;line-height:1.1;letter-spacing:-0.025em;margin-bottom:14px;}
      p{font-size:18px;color:#cbd5e1;line-height:1.45;}
      .preview-wrap{
        position:relative;width:640px;height:450px;flex-shrink:0;
      }
      .shot-main{
        width:560px;height:360px;border-radius:14px;overflow:hidden;
        border:1px solid rgba(255,255,255,0.18);box-shadow:0 24px 60px rgba(0,0,0,0.7);
      }
      .shot-main img{width:100%;height:100%;object-fit:cover;object-position:left bottom;display:block;}
      .shot-pop{
        position:absolute;right:0;bottom:0;width:270px;border-radius:12px;overflow:hidden;
        border:1px solid rgba(255,255,255,0.22);box-shadow:0 22px 54px rgba(0,0,0,0.85);
      }
      .shot-pop img{width:100%;display:block;}
    </style></head><body>
      <div class="left">
        <div style="display:flex;align-items:center;gap:14px;margin-bottom:22px;">
          ${logoSvg({ size: 58 })}
          <span style="font-size:24px;font-weight:800;letter-spacing:-0.02em;">LoopTube</span>
        </div>
        <div class="pill">Chrome Extension · Free &amp; 100% Private</div>
        <h1>Loop any YouTube video — once, ten times, or forever.</h1>
        <p>Visual A–B progress bar markers, 0.25×–2× playback speed, live repeat counter, keyboard shortcuts &amp; per-video saved loops.</p>
      </div>
      <div class="preview-wrap">
        <div class="shot-main"><img src="data:image/png;base64,${shot2PageB64}"/></div>
        <div class="shot-pop"><img src="data:image/png;base64,${popupMainB64}"/></div>
      </div>
    </body></html>`,
    1400,
    560,
    resolve(out, 'promo-marquee-1400x560.png'),
  );

  await browser.close();
  console.log('Store assets written to', out);
} finally {
  rmSync(profileDir, { recursive: true, force: true });
}
