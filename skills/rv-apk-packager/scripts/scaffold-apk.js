#!/usr/bin/env node
/**
 * scaffold-apk.js - 从 apk-kit 模板一键生成可编译的 Android APK 工程（支持 remote / embedded 双模式）
 *
 * 用法：
 *   node scaffold-apk.js \
 *     --mode remote|embedded \
 *     --source <单科目录或复习总集目录> \
 *     --out <apkbuild工程输出目录> \
 *     --app-name "<应用显示名>" \
 *     --package "top.review.demo" \
 *     --version "1.0" \
 *     --code 1 \
 *     [--home-url "https://review.example.com/"] \
 *     [--force-update true|false] \
 *     [--update-note "更新说明"] \
 *     [--apk-file "<名>.apk"] \
 *     [--keystore "<已有keystore路径>"] \
 *     [--inject-pos-memory]
 */
'use strict';

const fs = require('fs');
const path = require('path');

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    if (k === '--inject-pos-memory') {
      args.injectPosMemory = true;
    } else if (k.startsWith('--') && i + 1 < argv.length) {
      args[k.slice(2)] = argv[++i];
    }
  }
  return args;
}

function copyDirSync(src, dst, filterFn) {
  fs.mkdirSync(dst, { recursive: true });
  for (const ent of fs.readdirSync(src, { withFileTypes: true })) {
    if (ent.name.startsWith('.')) continue;
    const sp = path.join(src, ent.name);
    const dp = path.join(dst, ent.name);
    if (filterFn && !filterFn(sp, ent)) continue;
    if (ent.isDirectory()) {
      copyDirSync(sp, dp, filterFn);
    } else {
      fs.copyFileSync(sp, dp);
    }
  }
}

function escapeJava(s) {
  return String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, '\\n');
}

function hexToJavaArgb(hex) {
  const clean = String(hex || '#0F2744').trim().replace(/^#/, '');
  const full = clean.length === 3
    ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
    : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return '0xFF0F2744';
  return '0xFF' + full.toUpperCase();
}

function extractHeaderColorFromDir(dirPath) {
  const sources = [];
  const themePath = path.join(dirPath, 'theme.css');
  const idxPath = path.join(dirPath, 'index.html');
  if (fs.existsSync(themePath)) sources.push(fs.readFileSync(themePath, 'utf8'));
  if (fs.existsSync(idxPath)) sources.push(fs.readFileSync(idxPath, 'utf8').slice(0, 60000));
  for (const t of sources) {
    const m = t.match(/--color-header\s*:\s*(#[0-9a-fA-F]{6}|#[0-9a-fA-F]{3})\b/);
    if (m) return m[1];
  }
  return '#0F2744';
}

function detectSubjects(sourceDir) {
  const metaPath = path.join(sourceDir, 'hub-meta.json');
  if (fs.existsSync(metaPath)) {
    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    if (Array.isArray(meta.subjects) && meta.subjects.length > 0) {
      return meta.subjects.map(s => ({
        name: s.name,
        headerColor: s.headerColor || '#0F2744',
        bytes: s.bytes || 0,
        htmlPath: path.join(sourceDir, s.relPath || path.join('data', s.name, 'index.html'))
      }));
    }
  }
  const dataDir = path.join(sourceDir, 'data');
  if (fs.existsSync(dataDir) && fs.statSync(dataDir).isDirectory()) {
    const list = [];
    for (const ent of fs.readdirSync(dataDir, { withFileTypes: true })) {
      if (!ent.isDirectory() || ent.name.startsWith('.')) continue;
      const subDir = path.join(dataDir, ent.name);
      const htmlPath = path.join(subDir, 'index.html');
      if (!fs.existsSync(htmlPath)) continue;
      list.push({
        name: ent.name,
        headerColor: extractHeaderColorFromDir(subDir),
        bytes: fs.statSync(htmlPath).size,
        htmlPath
      });
    }
    if (list.length > 0) return list;
  }
  return [];
}

function injectPosMemoryFile(htmlPath, posScript) {
  let html = fs.readFileSync(htmlPath, 'utf8');
  html = html.replace(/\r?\n?<script id="rv-pos-memory">[\s\S]*?<\/script>\r?\n?/gi, '\n');
  const tag = `\n<script id="rv-pos-memory">\n${posScript.trim()}\n</script>\n`;
  if (/<\/body>/i.test(html)) {
    html = html.replace(/<\/body>/i, tag + '</body>');
  } else {
    html += tag;
  }
  fs.writeFileSync(htmlPath, html, 'utf8');
}

function computeAllowedSuffix(host) {
  const parts = host.toLowerCase().split('.').filter(Boolean);
  if (parts.length >= 2) {
    return '.' + parts.slice(-2).join('.');
  }
  return '.' + host.toLowerCase();
}

function renderTemplate(str, vars) {
  let out = str;
  for (const [k, v] of Object.entries(vars)) {
    out = out.split(`{{${k}}}`).join(String(v));
  }
  const leftovers = out.match(/\{\{[A-Z0-9_]+\}\}/g);
  if (leftovers) {
    throw new Error('模板存在未替换占位符: ' + [...new Set(leftovers)].join(', '));
  }
  return out;
}

function main() {
  const args = parseArgs(process.argv);
  const mode = (args.mode || '').toLowerCase();
  if (!['remote', 'embedded'].includes(mode) || !args.source || !args.out) {
    console.error('用法: node scaffold-apk.js --mode remote|embedded --source <目录> --out <工程目录> [--app-name <名>] [--package <包名>] [--version <1.0>] [--code <1>] [--home-url <https://...>]');
    process.exit(1);
  }

  const sourceDir = path.resolve(args.source);
  const outDir = path.resolve(args.out);
  const kitDir = path.resolve(__dirname, '..', 'apk-kit');
  const appName = (args['app-name'] || path.basename(sourceDir) || '复习总集').trim();
  const packageId = (args.package || 'top.review.app').trim();
  const versionName = (args.version || '1.0.0').trim();
  const versionCode = parseInt(args.code || '1', 10);
  if (!/^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/.test(packageId)) {
    throw new Error(`非法 Android 包名: ${packageId}`);
  }
  if (!Number.isInteger(versionCode) || versionCode < 1) {
    throw new Error(`非法 versionCode: ${args.code}`);
  }

  let homeUrl = (args['home-url'] || '').trim();
  let homeHost = '';
  let allowedSuffix = '';
  if (mode === 'remote') {
    if (!/^https:\/\/[^/\s]+/i.test(homeUrl)) {
      throw new Error('remote 模式必须提供合法的 https:// --home-url');
    }
    if (!homeUrl.endsWith('/') && !homeUrl.endsWith('.html')) {
      homeUrl += '/';
    }
    const u = new URL(homeUrl);
    homeHost = u.hostname;
    allowedSuffix = computeAllowedSuffix(homeHost);
  }

  const subjects = detectSubjects(sourceDir);
  const isHub = subjects.length > 0;
  const singleColor = !isHub ? extractHeaderColorFromDir(sourceDir) : '#F2F6FB';

  // 按学科名长度降序排布，彻底避免子串误匹配（如「中药药理学」必先于「药理学」）
  const byKeyLen = [...subjects].sort((a, b) => b.name.length - a.name.length || a.name.localeCompare(b.name, 'zh-CN'));
  // 按体积降序排布预取顺序
  const byBytesDesc = [...subjects].sort((a, b) => (b.bytes || 0) - (a.bytes || 0));

  const subjectKeysJava = byKeyLen.map(s => `"${escapeJava(s.name)}"`).join(', ');
  const subjectColorsJava = byKeyLen.map(s => hexToJavaArgb(s.headerColor)).join(', ');
  const prefetchOrderJava = byBytesDesc.map(s => `"${escapeJava(s.name)}"`).join(', ');

  // 1. 准备工程目录 & 复制 res/ + build.ps1
  fs.mkdirSync(outDir, { recursive: true });
  const dstRes = path.join(outDir, 'res');
  if (fs.existsSync(dstRes)) fs.rmSync(dstRes, { recursive: true, force: true });
  copyDirSync(path.join(kitDir, 'res'), dstRes, (_sp, ent) => ent.name !== 'strings.xml.tmpl');

  const stringsTmpl = fs.readFileSync(path.join(kitDir, 'res', 'values', 'strings.xml.tmpl'), 'utf8');
  fs.writeFileSync(
    path.join(dstRes, 'values', 'strings.xml'),
    renderTemplate(stringsTmpl, { APP_NAME: appName.replace(/&/g, '&amp;').replace(/</g, '&lt;') }),
    'utf8'
  );
  fs.copyFileSync(path.join(kitDir, 'build.ps1'), path.join(outDir, 'build.ps1'));

  // 2. 渲染 AndroidManifest.xml
  const permissionsXml = mode === 'remote'
    ? '    <uses-permission android:name="android.permission.INTERNET" />\n    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />\n'
    : '    <!-- Embedded offline mode: zero network permissions required -->\n';
  const manifestTmpl = fs.readFileSync(path.join(kitDir, 'AndroidManifest.xml.tmpl'), 'utf8');
  fs.writeFileSync(
    path.join(outDir, 'AndroidManifest.xml'),
    renderTemplate(manifestTmpl, {
      PACKAGE_ID: packageId,
      VERSION_CODE: versionCode,
      VERSION_NAME: versionName,
      PERMISSIONS_XML: permissionsXml
    }),
    'utf8'
  );

  // 3. 渲染 MainActivity.java
  const javaDir = path.join(outDir, 'src', ...packageId.split('.'));
  fs.mkdirSync(javaDir, { recursive: true });
  const tmplName = mode === 'remote' ? 'MainActivity.remote.java.tmpl' : 'MainActivity.embedded.java.tmpl';
  const javaTmpl = fs.readFileSync(path.join(kitDir, tmplName), 'utf8');
  const javaOut = renderTemplate(javaTmpl, {
    PACKAGE_ID: packageId,
    APP_NAME: escapeJava(appName),
    APP_VERSION: escapeJava(versionName),
    APP_VERSION_CODE: versionCode,
    HOME_URL: escapeJava(homeUrl),
    HOME_HOST: escapeJava(homeHost),
    ALLOWED_DOMAIN_SUFFIX: escapeJava(allowedSuffix),
    TOP_BG_DAY: hexToJavaArgb(singleColor),
    SUBJECT_KEYS_JAVA: subjectKeysJava,
    SUBJECT_COLORS_JAVA: subjectColorsJava,
    PREFETCH_ORDER_JAVA: prefetchOrderJava
  });
  fs.writeFileSync(path.join(javaDir, 'MainActivity.java'), javaOut, 'utf8');

  // 4. 复用已有 keystore（如果传入）
  if (args.keystore) {
    const ksSrc = path.resolve(args.keystore);
    if (!fs.existsSync(ksSrc)) throw new Error(`指定的 keystore 不存在: ${ksSrc}`);
    fs.copyFileSync(ksSrc, path.join(outDir, 'app.keystore'));
  }

  // 5. 模式专属处理
  const posScript = fs.readFileSync(path.join(kitDir, 'pos-memory.js'), 'utf8');
  if (mode === 'embedded') {
    const assetsWww = path.join(outDir, 'assets', 'www');
    if (fs.existsSync(assetsWww)) fs.rmSync(assetsWww, { recursive: true, force: true });
    // 严格白名单：只打包运行时真正需要的静态网页资源，绝不把原始 PDF/DOCX/中间 data 卷进 APK
    const allowExts = new Set(['.html', '.htm', '.css', '.js', '.svg', '.png', '.jpg', '.jpeg', '.webp', '.woff2']);
    const skipDirs = new Set(['apkbuild', 'raw', 'processed', 'sample', 'temporary', 'script', 'node_modules']);
    copyDirSync(sourceDir, assetsWww, (_sp, ent) => {
      if (ent.isDirectory()) {
        if (!isHub && ent.name === 'data') return false;
        return !skipDirs.has(ent.name) && !ent.name.startsWith('.');
      }
      if (ent.name === 'hub-meta.json' || ent.name === 'version.json') return false;
      return allowExts.has(path.extname(ent.name).toLowerCase());
    });
    if (args.injectPosMemory) {
      if (isHub) {
        for (const s of subjects) {
          const p = path.join(assetsWww, 'data', s.name, 'index.html');
          if (fs.existsSync(p)) injectPosMemoryFile(p, posScript);
        }
      } else {
        const p = path.join(assetsWww, 'index.html');
        if (fs.existsSync(p)) injectPosMemoryFile(p, posScript);
      }
    }
  } else {
    // remote 模式：清理可能残留的 assets 目录；按需注入 pos-memory 并更新 version.json
    const assetsDir = path.join(outDir, 'assets');
    if (fs.existsSync(assetsDir)) fs.rmSync(assetsDir, { recursive: true, force: true });
    if (args.injectPosMemory) {
      if (isHub) {
        for (const s of subjects) {
          if (fs.existsSync(s.htmlPath)) injectPosMemoryFile(s.htmlPath, posScript);
        }
      } else {
        const p = path.join(sourceDir, 'index.html');
        if (fs.existsSync(p)) injectPosMemoryFile(p, posScript);
      }
    }
    const apkFile = args['apk-file'] || `${appName}.apk`;
    const forceUpdate = String(args['force-update'] || 'true').toLowerCase() !== 'false';
    const updateNote = args['update-note'] || `更新至 v${versionName}：优化离线缓存与流畅体验。`;
    const verObj = {
      apkName: versionName,
      apkCode: versionCode,
      force: forceUpdate,
      minApkName: forceUpdate ? versionName : '',
      minApkCode: forceUpdate ? versionCode : 0,
      note: updateNote,
      apkUrl: apkFile
    };
    fs.writeFileSync(path.join(sourceDir, 'version.json'), JSON.stringify(verObj, null, 2) + '\n', 'utf8');
  }

  console.log(`SCAFFOLD_OK: mode=${mode} out=${outDir}`);
  console.log(`  app=${appName} pkg=${packageId} v=${versionName} (code=${versionCode}) hub=${isHub} subjects=${subjects.length}`);
  if (mode === 'remote') {
    console.log(`  homeUrl=${homeUrl} host=${homeHost} suffix=${allowedSuffix}`);
  } else {
    console.log(`  embedded assets -> ${path.join(outDir, 'assets', 'www')}`);
  }
}

main();
