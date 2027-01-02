#!/usr/bin/env node
/**
 * build-hub.js - 将多个学科复习网页整合为标准「复习总集」静态站点
 *
 * 用法：
 *   node build-hub.js --out <总集输出目录> --title <总集标题> --sources <学科目录1,学科目录2,...>
 *   node build-hub.js --out <总集输出目录> --title <总集标题> --parent <包含多科子目录的父目录>
 *
 * 可选参数：
 *   --no-apk-btn        隐藏顶栏「安卓下载」按钮（纯网页总集时推荐）
 *   --no-sync           隐藏右上角「跨设备同步码」设置按钮（未部署同步后端时使用）
 *   --apk-file <名>     指定 APK 文件名（默认 复习总集.apk）
 *   --apk-ver <版本>    指定按钮悬浮提示版本号（如 1.0）
 *
 * 产出：
 *   <out>/index.html          Soft UI 多学科导航页（已写入 window.__HUB_SNAPSHOT__）
 *   <out>/404.html            404 兜底页
 *   <out>/refresh.ps1         静态目录刷新脚本（PowerShell 5.1/7 通用）
 *   <out>/刷新目录.bat        Windows 一键刷新入口
 *   <out>/data/<学科名>/      各科完整网页及附属文件
 *   <out>/hub-meta.json       结构化元数据（含各科 --color-header 主题色，可直接传给 rv-apk-packager）
 */
'use strict';

const fs = require('fs');
const path = require('path');

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    if (k === '--no-apk-btn') {
      args.noApkBtn = true;
    } else if (k === '--no-sync') {
      args.noSync = true;
    } else if (k.startsWith('--') && i + 1 < argv.length) {
      args[k.slice(2)] = argv[++i];
    }
  }
  return args;
}

const SUBJECT_KEEP_FILES = new Set([
  'index.html',
  'theme.css',
  'answer-audit.md',
  'polish-report.md',
  'index.html-fill-report.txt'
]);

function copySubjectFilesSync(src, dst) {
  if (path.resolve(src) === path.resolve(dst)) return;
  fs.mkdirSync(dst, { recursive: true });
  for (const ent of fs.readdirSync(src, { withFileTypes: true })) {
    if (!ent.isFile()) continue;
    if (!SUBJECT_KEEP_FILES.has(ent.name)) continue;
    fs.copyFileSync(path.join(src, ent.name), path.join(dst, ent.name));
  }
}

function extractTitle(html) {
  const m = html.match(/<title>\s*([\s\S]*?)\s*<\/title>/i);
  return m ? m[1].replace(/\s+/g, ' ').trim() : '';
}

function extractThemeVar(dirPath, html, varName, fallback) {
  const sources = [];
  const themePath = path.join(dirPath, 'theme.css');
  if (fs.existsSync(themePath)) sources.push(fs.readFileSync(themePath, 'utf8'));
  sources.push(html.slice(0, 80000));
  const re = new RegExp(varName + '\\s*:\\s*(#[0-9a-fA-F]{6}|#[0-9a-fA-F]{3})\\b');
  for (const text of sources) {
    const m = text.match(re);
    if (m) {
      let hex = m[1].toUpperCase();
      if (hex.length === 4) hex = '#' + hex[1] + hex[1] + hex[2] + hex[2] + hex[3] + hex[3];
      return hex;
    }
  }
  return fallback;
}

function extractHeaderColor(dirPath, html) {
  return extractThemeVar(dirPath, html, '--color-header', '#0F2744');
}

function extractAccentColor(dirPath, html, fallback) {
  return extractThemeVar(dirPath, html, '--color-accent', fallback || '#2563EB');
}

function countSubjectStats(html) {
  const concepts = (html.match(/"mastery"\s*:/g) || []).length;
  const questions = (html.match(/"stem"\s*:/g) || []).length;
  return { concepts, questions };
}

function formatDate(d) {
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function resolveSubjectDir(cand) {
  // 1. 优先命中 subject-review-generator 标准输出子目录：<工作根>/<学科名>/index.html（避开工作根里的 raw/PDF）
  const nestedSame = path.join(cand, path.basename(cand));
  if (fs.existsSync(path.join(nestedSame, 'index.html'))) {
    return nestedSame;
  }
  // 2. 直接是学科产物目录：<学科名>/index.html（排除已有总集）
  if (fs.existsSync(path.join(cand, 'index.html'))) {
    const probe = fs.readFileSync(path.join(cand, 'index.html'), 'utf8').slice(0, 40000);
    if (!probe.includes('window.__HUB_SNAPSHOT__')) return cand;
    return null;
  }
  // 3. 工作目录下存在唯一含 index.html 的非 data/script 子目录
  if (fs.existsSync(cand) && fs.statSync(cand).isDirectory()) {
    const hits = [];
    for (const ent of fs.readdirSync(cand, { withFileTypes: true })) {
      if (!ent.isDirectory() || ent.name.startsWith('.') || ent.name === 'data' || ent.name === 'script') continue;
      const sub = path.join(cand, ent.name);
      if (fs.existsSync(path.join(sub, 'index.html'))) hits.push(sub);
    }
    if (hits.length === 1) return hits[0];
  }
  return null;
}

function discoverSubjectDirs(args, outDir) {
  const outResolved = path.resolve(outDir);
  const dirs = [];
  if (args.sources) {
    for (const raw of args.sources.split(',')) {
      const p = raw.trim();
      if (!p) continue;
      const abs = path.resolve(p);
      const resolved = resolveSubjectDir(abs);
      if (resolved) {
        dirs.push(resolved);
      } else {
        throw new Error(`源目录缺少 index.html: ${abs}`);
      }
    }
  } else if (args.parent) {
    const parentAbs = path.resolve(args.parent);
    if (!fs.existsSync(parentAbs)) {
      throw new Error(`父目录不存在: ${parentAbs}`);
    }
    for (const ent of fs.readdirSync(parentAbs, { withFileTypes: true })) {
      if (!ent.isDirectory() || ent.name.startsWith('.')) continue;
      const cand = path.join(parentAbs, ent.name);
      if (path.resolve(cand) === outResolved) continue;
      const resolved = resolveSubjectDir(cand);
      if (resolved) dirs.push(resolved);
    }
  } else {
    throw new Error('请指定 --sources <dir1,dir2,...> 或 --parent <父目录>');
  }
  if (dirs.length === 0) {
    throw new Error('未发现任何包含 index.html 的学科复习页目录');
  }
  return dirs;
}

function main() {
  const args = parseArgs(process.argv);
  if (!args.out) {
    console.error('用法: node build-hub.js --out <输出目录> [--title <标题>] (--sources <d1,d2> | --parent <父目录>) [--no-apk-btn]');
    process.exit(1);
  }

  const outDir = path.resolve(args.out);
  const title = (args.title || path.basename(outDir) || '复习总集').trim();
  const kitDir = path.resolve(__dirname, '..', 'hub-kit');
  const subjectDirs = discoverSubjectDirs(args, outDir);

  fs.mkdirSync(path.join(outDir, 'data'), { recursive: true });

  const folders = [];
  const subjectsMeta = [];
  let latestMs = 0;

  for (const sdir of subjectDirs) {
    const name = path.basename(sdir);
    const dstSub = path.join(outDir, 'data', name);
    copySubjectFilesSync(sdir, dstSub);

    const idxPath = path.join(dstSub, 'index.html');
    const html = fs.readFileSync(idxPath, 'utf8');
    const stat = fs.statSync(idxPath);
    if (stat.mtimeMs > latestMs) latestMs = stat.mtimeMs;

    const pageTitle = extractTitle(html) || `${name} 复习`;
    const headerColor = extractHeaderColor(dstSub, html);
    const accentColor = extractAccentColor(dstSub, html, headerColor);
    const { concepts, questions } = countSubjectStats(html);

    folders.push({ name, hasPage: true, pageTitle, headerColor, accentColor, concepts, questions });
    subjectsMeta.push({
      name,
      pageTitle,
      headerColor,
      accentColor,
      concepts,
      questions,
      relPath: `data/${name}/index.html`,
      bytes: stat.size
    });
  }

  // 生成总集核心静态文件
  let hubHtml = fs.readFileSync(path.join(kitDir, 'index.html.tmpl'), 'utf8');
  const snap = {
    title,
    updatedAt: latestMs ? formatDate(new Date(latestMs)) : formatDate(new Date()),
    folders
  };
  const snapJson = JSON.stringify(snap).replace(/<\//g, '<\\/');
  const syncDisableLine = args.noSync ? "\n  window.__RV_SYNC_API__ = '';" : '';
  hubHtml = hubHtml.replace(
    /window\.__HUB_SNAPSHOT__\s*=\s*\{[\s\S]*?\};/,
    () => `window.__HUB_SNAPSHOT__ = ${snapJson};${syncDisableLine}`
  );
  hubHtml = hubHtml.replace(/<title>[^<]*<\/title>/i, () => `<title>${title}</title>`);

  const apkFile = args['apk-file'] || '复习总集.apk';
  const apkVer = args['apk-ver'] || '';
  if (args.noApkBtn) {
    const apkBtnRe = /<a\b[^>]*\bclass="[^"]*\bapk-btn\b[^"]*"[^>]*>[\s\S]*?<\/a>/;
    if (!apkBtnRe.test(hubHtml)) {
      throw new Error('--no-apk-btn 未在模板中匹配到 .apk-btn 按钮，请检查 hub-kit/index.html.tmpl');
    }
    hubHtml = hubHtml.replace(apkBtnRe, '<!-- apk-btn omitted (web-only hub) -->');
  } else {
    const encodedApk = encodeURIComponent(apkFile);
    const tipTitle = apkVer ? `下载安卓客户端 ${apkFile}（v${apkVer}）` : `下载安卓客户端 ${apkFile}`;
    hubHtml = hubHtml
      .replace(/href="%E5%A4%8D%E4%B9%A0%E6%80%BB%E9%9B%86\.apk"/, () => `href="${encodedApk}"`)
      .replace(/download="复习总集\.apk"/, () => `download="${apkFile}"`)
      .replace(/title="下载安卓客户端[^"]*"/, () => `title="${tipTitle}"`);
  }

  if (args.noSync) {
    const syncBtnRe = /<button\b[^>]*\bid="btnHubSettings"[^>]*>[\s\S]*?<\/button>/;
    if (!syncBtnRe.test(hubHtml)) {
      throw new Error('--no-sync 未在模板中匹配到 #btnHubSettings 按钮，请检查 hub-kit/index.html.tmpl');
    }
    hubHtml = hubHtml.replace(syncBtnRe, '<!-- sync settings button omitted (no backend mode) -->');
  }

  fs.writeFileSync(path.join(outDir, 'index.html'), hubHtml, 'utf8');
  fs.copyFileSync(path.join(kitDir, '404.html'), path.join(outDir, '404.html'));
  fs.copyFileSync(path.join(kitDir, 'refresh.ps1'), path.join(outDir, 'refresh.ps1'));
  fs.copyFileSync(path.join(kitDir, '刷新目录.bat'), path.join(outDir, '刷新目录.bat'));

  // 写入 hub-meta.json 供 rv-apk-packager 直接读取学科与配色映射
  const meta = {
    title,
    updatedAt: snap.updatedAt,
    hubDir: outDir,
    subjectCount: subjectsMeta.length,
    subjects: subjectsMeta
  };
  fs.writeFileSync(path.join(outDir, 'hub-meta.json'), JSON.stringify(meta, null, 2) + '\n', 'utf8');

  // 验收：确认所有学科页可读且 index.html 无语法缺失
  let missing = 0;
  for (const s of subjectsMeta) {
    const p = path.join(outDir, s.relPath);
    if (!fs.existsSync(p) || fs.statSync(p).size <= 0) {
      console.error(`FAIL missing subject page: ${p}`);
      missing++;
    }
  }
  if (missing > 0) process.exit(2);

  console.log(`HUB_OK: ${outDir}`);
  console.log(`  title: ${title}`);
  console.log(`  subjects (${subjectsMeta.length}):`);
  for (const s of subjectsMeta) {
    console.log(`    - ${s.name} (${s.headerColor}, ${(s.bytes / 1024).toFixed(1)} KB) -> ${s.relPath}`);
  }
}

main();
