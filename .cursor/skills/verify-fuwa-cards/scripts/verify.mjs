#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { mkdirSync, openSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const app = resolve(repo, 'app');
const evidence = resolve(repo, 'verify-evidence');
const runFile = resolve(evidence, 'run.json');
const profile = resolve(evidence, 'profile');
const shots = resolve(evidence, 'save-card');
const url = 'http://127.0.0.1:1470/';
const chrome = '/usr/bin/google-chrome';

const cmd = process.argv[2];

function readRun() {
  if (!existsSync(runFile)) throw new Error('No verify run. Launch first.');
  return JSON.parse(readFileSync(runFile, 'utf8'));
}

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function waitReady(pid) {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (!alive(pid)) throw new Error('Dev server exited before it was ready. See verify-evidence/dev.log');
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error('Dev server did not answer on port 1470');
}

async function launch() {
  mkdirSync(evidence, { recursive: true });
  rmSync(profile, { recursive: true, force: true });
  mkdirSync(profile, { recursive: true });
  const log = openSync(resolve(evidence, 'dev.log'), 'w');
  const child = spawn('npm', ['run', 'dev'], {
    cwd: app,
    detached: true,
    stdio: ['ignore', log, log],
  });
  child.unref();
  const run = { pid: child.pid, url, profile, started: new Date().toISOString() };
  writeFileSync(runFile, JSON.stringify(run, null, 2));
  await waitReady(child.pid);
  console.log(`ready ${url} pid ${child.pid} profile ${profile}`);
}

async function doctor() {
  const run = readRun();
  const up = alive(run.pid);
  let http = 0;
  let body = '';
  try {
    const res = await fetch(run.url);
    http = res.status;
    body = await res.text();
  } catch (e) {
    body = e.message;
  }
  const ours = run.profile === profile && existsSync(profile);
  const ok = up && http === 200 && body.includes('Fuwa Cards') && ours;
  console.log(JSON.stringify({ ok, pid: run.pid, up, http, profile: ours, url: run.url }, null, 2));
  if (!ok) process.exit(1);
}

async function click(page, name) {
  const found = await page.evaluate((label) => {
    const el = [...document.querySelectorAll('button')].find((b) => {
      if (b.disabled) return false;
      return b.getAttribute('aria-label') === label || b.textContent.trim() === label;
    });
    if (!el) return false;
    el.click();
    return true;
  }, name);
  if (!found) throw new Error(`No enabled button named ${name}`);
}

async function fill(page, label, value) {
  const found = await page.evaluate((name, text) => {
    const el = [...document.querySelectorAll('label')]
      .find((l) => l.innerText.trim().startsWith(name))
      ?.querySelector('input,textarea');
    if (!el) return false;
    el.focus();
    el.value = text;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  }, label, value);
  if (!found) throw new Error(`No field named ${label}`);
}

async function waitText(page, text) {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    const hit = await page.evaluate((t) => document.body.innerText.includes(t), text);
    if (hit) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  const body = await page.evaluate(() => document.body.innerText);
  throw new Error(`Did not see ${JSON.stringify(text)}.\n${body}`);
}

async function drive() {
  const run = readRun();
  if (!alive(run.pid)) throw new Error('Dev server is not running');
  mkdirSync(shots, { recursive: true });
  const puppeteer = createRequire(resolve(app, 'package.json'))('puppeteer-core');
  const browser = await puppeteer.launch({
    executablePath: chrome,
    headless: true,
    userDataDir: run.profile,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
  });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 420, height: 844 });
    await page.goto(run.url, { waitUntil: 'networkidle0' });
    await waitText(page, 'Fuwa Cards');
    await page.evaluate(() => {
      const skip = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Skip');
      if (skip) skip.click();
    });
    await click(page, 'Add');
    await click(page, 'Deck');
    await waitText(page, 'Deck name');
    await fill(page, 'Deck name', 'Animals');
    await page.screenshot({ path: resolve(shots, 'new-deck.png') });
    await click(page, 'Save deck');
    await waitText(page, 'Deck saved');
    await waitText(page, 'Animals');
    await click(page, 'New card');
    await waitText(page, 'Front');
    await fill(page, 'Front', 'cat');
    await fill(page, 'Back', 'a small animal');
    await page.screenshot({ path: resolve(shots, 'new-card.png') });
    await click(page, 'Save card');
    await waitText(page, 'Card saved');
    await waitText(page, 'cat');
    await waitText(page, 'a small animal');
    const before = await page.evaluate(() => localStorage.getItem('fuwa-cards'));
    writeFileSync(resolve(shots, 'before-reload.txt'), await page.evaluate(() => document.body.innerText));
    await page.screenshot({ path: resolve(shots, 'before-reload.png') });
    await page.reload({ waitUntil: 'networkidle0' });
    await waitText(page, 'Fuwa Cards');
    await click(page, 'Animals');
    await waitText(page, 'cat');
    await waitText(page, 'a small animal');
    const after = await page.evaluate(() => localStorage.getItem('fuwa-cards'));
    writeFileSync(resolve(shots, 'after-reload.txt'), await page.evaluate(() => document.body.innerText));
    writeFileSync(resolve(shots, 'stored.json'), after ?? '');
    await page.screenshot({ path: resolve(shots, 'after-reload.png') });
    const parsed = JSON.parse(after);
    const same = before === after;
    const ok = same && parsed.decks.some((d) => d.name === 'Animals') && parsed.cards.some((c) => c.front === 'cat' && c.back === 'a small animal');
    writeFileSync(resolve(shots, 'report.json'), JSON.stringify({ ok, sameStorage: same, url: run.url, profile: run.profile }, null, 2));
    console.log(ok ? 'save-card proved' : 'save-card failed');
    if (!ok) process.exit(1);
  } finally {
    await browser.close();
  }
}

function cleanup() {
  if (!existsSync(runFile)) {
    console.log('nothing to stop');
    return;
  }
  const run = readRun();
  if (alive(run.pid)) {
    try {
      process.kill(-run.pid, 'SIGTERM');
    } catch {
      process.kill(run.pid, 'SIGTERM');
    }
  }
  rmSync(profile, { recursive: true, force: true });
  rmSync(runFile, { force: true });
  console.log(`stopped pid ${run.pid}. Evidence remains in ${shots}`);
}

const steps = { launch, doctor, drive, cleanup };
if (!steps[cmd]) {
  console.error('Use launch, doctor, drive, or cleanup');
  process.exit(2);
}
Promise.resolve(steps[cmd]()).catch((e) => {
  console.error(e.stack || e.message);
  process.exit(1);
});
