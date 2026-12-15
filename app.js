(function () {
  'use strict';

  // ---------- State ----------
  const state = {
    activeTab: 'toMd',       // 'toMd' | 'fromMd'
    inputMode: 'rich',       // 'rich' | 'raw'
    history: [],
    toastTimer: null
  };

  // ---------- DOM Elements ----------
  const els = {
    themeColorMeta: document.getElementById('themeColorMeta'),
    btnTheme: document.getElementById('btnTheme'),
    iconMoon: document.getElementById('iconMoon'),
    iconSun: document.getElementById('iconSun'),
    btnInstallGuide: document.getElementById('btnInstallGuide'),
    installModal: document.getElementById('installModal'),
    btnCloseInstall: document.getElementById('btnCloseInstall'),
    btnConfirmInstall: document.getElementById('btnConfirmInstall'),
    btnHistory: document.getElementById('btnHistory'),
    historyBadge: document.getElementById('historyBadge'),
    historyModal: document.getElementById('historyModal'),
    btnCloseHistory: document.getElementById('btnCloseHistory'),
    btnClearHistory: document.getElementById('btnClearHistory'),
    historyList: document.getElementById('historyList'),
    toast: document.getElementById('toast'),

    tabToMd: document.getElementById('tabToMd'),
    tabFromMd: document.getElementById('tabFromMd'),
    panelToMd: document.getElementById('panelToMd'),
    panelFromMd: document.getElementById('panelFromMd'),

    fileInputToMd: document.getElementById('fileInputToMd'),
    toMdFileName: document.getElementById('toMdFileName'),
    modeRichPaste: document.getElementById('modeRichPaste'),
    modeRawInput: document.getElementById('modeRawInput'),
    toMdInputLabel: document.getElementById('toMdInputLabel'),
    optGfm: document.getElementById('optGfm'),
    optCleanBlank: document.getElementById('optCleanBlank'),
    richPasteBox: document.getElementById('richPasteBox'),
    rawInputBox: document.getElementById('rawInputBox'),
    btnClearToMd: document.getElementById('btnClearToMd'),
    mdOutputBox: document.getElementById('mdOutputBox'),
    toMdStats: document.getElementById('toMdStats'),
    btnSendToPreview: document.getElementById('btnSendToPreview'),
    btnCopyMd: document.getElementById('btnCopyMd'),
    btnDownloadMd: document.getElementById('btnDownloadMd'),
    btnShareMd: document.getElementById('btnShareMd'),

    fileInputFromMd: document.getElementById('fileInputFromMd'),
    exportFileName: document.getElementById('exportFileName'),
    btnClearFromMd: document.getElementById('btnClearFromMd'),
    mdInputBox: document.getElementById('mdInputBox'),
    mdPreviewBox: document.getElementById('mdPreviewBox'),
    fromMdStats: document.getElementById('fromMdStats'),
    btnExportPdf: document.getElementById('btnExportPdf'),
    btnExportWord: document.getElementById('btnExportWord'),
    btnExportHtml: document.getElementById('btnExportHtml'),
    btnCopyHtml: document.getElementById('btnCopyHtml'),
    printArea: document.getElementById('printArea')
  };

  // ---------- Performance helpers ----------
  // 입력할 때마다 전체 변환을 돌리지 않도록, 마지막 입력 후 잠시 기다렸다가 한 번만 실행합니다.
  const INPUT_DEBOUNCE_MS = 200;

  function debounce(fn, wait) {
    let timer = null;
    const debounced = function () {
      clearTimeout(timer);
      timer = setTimeout(() => { timer = null; fn(); }, wait);
    };
    // 대기 중인 변환이 있으면 즉시 실행 (복사·저장 직전에 최신 결과를 보장)
    debounced.flush = function () {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
        fn();
      }
    };
    debounced.cancel = function () {
      clearTimeout(timer);
      timer = null;
    };
    return debounced;
  }

  // 외부 스크립트를 필요할 때 한 번만 불러옵니다 (예: .docx 변환용 mammoth).
  const scriptPromises = {};
  function loadScriptOnce(src) {
    if (!scriptPromises[src]) {
      scriptPromises[src] = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = src;
        s.async = true;
        s.onload = () => resolve();
        s.onerror = () => {
          delete scriptPromises[src];
          s.remove();
          reject(new Error('Failed to load ' + src));
        };
        document.head.appendChild(s);
      });
    }
    return scriptPromises[src];
  }

  const MAMMOTH_SRC = 'vendor/mammoth.browser.min.js';

  // ---------- Security: HTML sanitizing ----------
  // 화면에 innerHTML로 넣는 모든 HTML은 이 함수를 거칩니다.
  // (붙여넣은 글이나 .md 파일 속 <img onerror=...> 같은 코드가 실행되지 않게 함)
  const PURIFY_BASE = {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['style', 'meta', 'link', 'base', 'title', 'form', 'iframe', 'object', 'embed'],
    // 붙여넣은 내용의 id/name 이 앱의 버튼 id와 겹치지 않도록 접두어를 붙임
    SANITIZE_NAMED_PROPS: true
  };

  function sanitizeHtml(html) {
    if (!html) return '';
    if (typeof DOMPurify !== 'undefined' && DOMPurify.isSupported) {
      return DOMPurify.sanitize(html, PURIFY_BASE);
    }
    return fallbackSanitize(html);
  }

  // DOMPurify를 못 불러온 경우를 위한 최소한의 안전장치
  function fallbackSanitize(html) {
    const doc = new DOMParser().parseFromString('<body>' + html + '</body>', 'text/html');
    doc.body.querySelectorAll('script,style,iframe,object,embed,link,meta,base,form,svg,math,template').forEach(el => el.remove());
    doc.body.querySelectorAll('*').forEach(el => {
      Array.from(el.attributes).forEach(attr => {
        const name = attr.name.toLowerCase();
        const value = attr.value.replace(/[\u0000- ]/g, '').toLowerCase();
        if (name.startsWith('on') || name === 'id' || name === 'name' ||
            ((name === 'href' || name === 'src' || name === 'xlink:href' || name === 'action' || name === 'formaction') &&
             (value.startsWith('javascript:') || value.startsWith('vbscript:') || (value.startsWith('data:') && !value.startsWith('data:image/'))))) {
          el.removeAttribute(attr.name);
        }
      });
    });
    return doc.body.innerHTML;
  }

  // ---------- Utilities ----------
  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.remove('opacity-0', 'translate-y-2');
    els.toast.classList.add('opacity-100', 'translate-y-0');
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
      els.toast.classList.add('opacity-0', 'translate-y-2');
      els.toast.classList.remove('opacity-100', 'translate-y-0');
    }, 2200);
  }

  async function copyText(text) {
    if (!text) {
      showToast('복사할 내용이 없습니다.');
      return;
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        showToast('클립보드에 복사했습니다.');
        return;
      }
    } catch (e) { /* fallback below */ }

    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    try {
      document.execCommand('copy');
      showToast('클립보드에 복사했습니다.');
    } catch (e) {
      showToast('복사에 실패했습니다.');
    }
    document.body.removeChild(ta);
  }

  function downloadBlob(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function saveHistory(title, mdContent) {
    if (!mdContent || !mdContent.trim()) return;
    const entry = {
      id: Date.now(),
      title: title || '변환 문서',
      time: new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }),
      md: mdContent
    };
    state.history = [entry, ...state.history.filter(h => h.md !== mdContent)].slice(0, 6);
    try {
      localStorage.setItem('md_pwa_history', JSON.stringify(state.history));
    } catch (e) { /* ignore storage errors */ }
    renderHistory();
  }

  function loadHistory() {
    try {
      const raw = localStorage.getItem('md_pwa_history');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          state.history = parsed.filter(h => h && typeof h.md === 'string');
        }
      }
    } catch (e) { /* ignore */ }
    renderHistory();
  }

  function renderHistory() {
    if (state.history.length > 0) {
      els.historyBadge.classList.remove('hidden');
    } else {
      els.historyBadge.classList.add('hidden');
    }

    if (state.history.length === 0) {
      els.historyList.innerHTML = '<p class="text-sm text-slate-400 text-center py-6">아직 저장된 변환 기록이 없습니다.</p>';
      return;
    }

    els.historyList.innerHTML = state.history.map(item => `
      <button type="button" data-history-id="${escapeHtml(item.id)}" class="history-item w-full text-left p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 hover:bg-blue-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 transition">
        <div class="flex items-center justify-between gap-2 mb-1">
          <span class="text-xs font-bold truncate">${escapeHtml(item.title)}</span>
          <span class="text-[11px] text-slate-400 shrink-0">${escapeHtml(item.time)}</span>
        </div>
        <p class="text-xs text-slate-500 dark:text-slate-400 truncate font-mono">${escapeHtml(String(item.md || '').slice(0, 80))}</p>
      </button>
    `).join('');
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ---------- Theme ----------
  function applyTheme(isDark) {
    document.documentElement.classList.toggle('dark', isDark);
    els.iconMoon.classList.toggle('hidden', isDark);
    els.iconSun.classList.toggle('hidden', !isDark);
    els.themeColorMeta.setAttribute('content', isDark ? '#0f172a' : '#f8fafc');
    try {
      localStorage.setItem('md_pwa_theme', isDark ? 'dark' : 'light');
    } catch (e) { /* ignore */ }
  }

  function initTheme() {
    let isDark = false;
    try {
      const saved = localStorage.getItem('md_pwa_theme');
      if (saved) isDark = saved === 'dark';
      else isDark = !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    } catch (e) { /* ignore */ }
    applyTheme(isDark);
  }

  // ---------- CSV to Markdown Table ----------
  function looksLikeCsv(text) {
    const lines = text.trim().split(/\r?\n/).filter(l => l.trim().length > 0);
    if (lines.length < 2) return false;
    const firstCommas = (lines[0].match(/,/g) || []).length;
    if (firstCommas < 1) return false;
    // Avoid misdetecting HTML as CSV
    if (/<[a-z][\s\S]*>/i.test(text)) return false;
    return lines.slice(1, 5).every(l => (l.match(/,/g) || []).length === firstCommas);
  }

  function parseCsvRow(row) {
    const result = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < row.length; i++) {
      const ch = row[i];
      if (ch === '"') {
        if (inQuotes && row[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        result.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    result.push(cur.trim());
    return result;
  }

  function csvToMarkdown(text) {
    const lines = text.trim().split(/\r?\n/).filter(l => l.trim().length > 0);
    if (lines.length === 0) return '';
    const rows = lines.map(parseCsvRow);
    const colCount = Math.max(...rows.map(r => r.length));
    const padRow = r => Array.from({ length: colCount }, (_, i) => (r[i] || '').replace(/\|/g, '\\|'));
    const header = '| ' + padRow(rows[0]).join(' | ') + ' |';
    const divider = '| ' + Array(colCount).fill('---').join(' | ') + ' |';
    const body = rows.slice(1).map(r => '| ' + padRow(r).join(' | ') + ' |');
    return [header, divider, ...body].join('\n');
  }

  // ---------- HTML / Text -> Markdown ----------
  // TurndownService는 GFM 옵션별로 한 번만 만들어 재사용합니다 (입력마다 새로 만들지 않음).
  const turndownCache = {};
  function getTurndown(useGfm) {
    const key = useGfm ? 'gfm' : 'plain';
    if (!turndownCache[key]) {
      const td = new TurndownService({
        headingStyle: 'atx',
        hr: '---',
        bulletListMarker: '-',
        codeBlockStyle: 'fenced'
      });
      if (useGfm && typeof turndownPluginGfm !== 'undefined') {
        td.use(turndownPluginGfm.gfm);
      }
      // Strip scripts and styles cleanly
      td.remove(['script', 'style', 'noscript']);
      turndownCache[key] = td;
    }
    return turndownCache[key];
  }

  function convertHtmlToMd(html) {
    if (!html || !html.trim()) return '';
    if (typeof TurndownService !== 'undefined') {
      const td = getTurndown(els.optGfm.checked);
      let md = td.turndown(html);
      if (els.optCleanBlank.checked) {
        md = md.replace(/\n{3,}/g, '\n\n').trim();
      }
      return md;
    }
    // Built-in DOM-based HTML -> Markdown converter (works even offline)
    return fallbackHtmlToMd(html);
  }

  function fallbackHtmlToMd(html) {
    // DOMParser로 만든 문서는 화면에 붙지 않아 스크립트·이미지 onerror가 실행되지 않습니다.
    const root = new DOMParser().parseFromString('<body>' + html + '</body>', 'text/html').body;
    root.querySelectorAll('script,style,noscript').forEach(el => el.remove());

    function walk(node, listDepth) {
      if (node.nodeType === 3) {
        return node.nodeValue.replace(/[ \t\r\n]+/g, ' ');
      }
      if (node.nodeType !== 1) return '';
      const tag = node.tagName.toLowerCase();
      const children = () => Array.from(node.childNodes).map(c => walk(c, listDepth)).join('');

      if (/^h[1-6]$/.test(tag)) {
        const level = Number(tag[1]);
        return '\n\n' + '#'.repeat(level) + ' ' + children().trim() + '\n\n';
      }
      if (tag === 'p' || tag === 'div') {
        const txt = children().trim();
        return txt ? '\n\n' + txt + '\n\n' : '';
      }
      if (tag === 'br') return '  \n';
      if (tag === 'hr') return '\n\n---\n\n';
      if (tag === 'strong' || tag === 'b') {
        const t = children().trim();
        return t ? '**' + t + '**' : '';
      }
      if (tag === 'em' || tag === 'i') {
        const t = children().trim();
        return t ? '*' + t + '*' : '';
      }
      if (tag === 'del' || tag === 's') {
        const t = children().trim();
        return t ? '~~' + t + '~~' : '';
      }
      if (tag === 'code') {
        if (node.parentElement && node.parentElement.tagName.toLowerCase() === 'pre') {
          return node.textContent;
        }
        return '`' + node.textContent.trim() + '`';
      }
      if (tag === 'pre') {
        return '\n\n```\n' + node.textContent.replace(/^\n|\n$/g, '') + '\n```\n\n';
      }
      if (tag === 'a') {
        const href = node.getAttribute('href') || '';
        const label = children().trim() || href;
        return href ? '[' + label + '](' + href + ')' : label;
      }
      if (tag === 'blockquote') {
        const lines = children().trim().split(/\n/).map(l => '> ' + l.trim());
        return '\n\n' + lines.join('\n') + '\n\n';
      }
      if (tag === 'ul' || tag === 'ol') {
        const items = Array.from(node.children).filter(c => c.tagName.toLowerCase() === 'li');
        const out = items.map((li, idx) => {
          const prefix = tag === 'ol' ? (idx + 1) + '. ' : '- ';
          const indent = '  '.repeat(listDepth);
          const cb = li.querySelector('input[type="checkbox"]');
          let content = Array.from(li.childNodes).map(c => walk(c, listDepth + 1)).join('').trim();
          if (cb) content = (cb.checked ? '[x] ' : '[ ] ') + content;
          return indent + prefix + content;
        }).join('\n');
        return '\n\n' + out + '\n\n';
      }
      if (tag === 'table' && els.optGfm.checked) {
        const rows = Array.from(node.querySelectorAll('tr')).map(tr =>
          Array.from(tr.querySelectorAll('th,td')).map(cell =>
            walk(cell, listDepth).trim().replace(/\n+/g, ' ').replace(/\|/g, '\\|')
          )
        ).filter(r => r.length > 0);
        if (rows.length === 0) return '';
        const cols = Math.max(...rows.map(r => r.length));
        const pad = r => Array.from({ length: cols }, (_, i) => r[i] || '');
        const header = '| ' + pad(rows[0]).join(' | ') + ' |';
        const sep = '| ' + Array(cols).fill('---').join(' | ') + ' |';
        const body = rows.slice(1).map(r => '| ' + pad(r).join(' | ') + ' |');
        return '\n\n' + [header, sep, ...body].join('\n') + '\n\n';
      }
      if (tag === 'input' && node.type === 'checkbox') return '';
      return children();
    }

    let md = walk(root, 0).replace(/[ \t]+\n/g, '\n').trim();
    if (els.optCleanBlank.checked) {
      md = md.replace(/\n{3,}/g, '\n\n');
    }
    return md;
  }

  function runToMdConversion() {
    debouncedToMd.cancel();
    let md = '';
    if (state.inputMode === 'rich') {
      const html = els.richPasteBox.innerHTML;
      if (!els.richPasteBox.textContent.trim() && !/<(img|table|hr)/i.test(html)) {
        md = '';
      } else {
        md = convertHtmlToMd(html);
      }
    } else {
      const raw = els.rawInputBox.value;
      if (!raw.trim()) {
        md = '';
      } else if (looksLikeCsv(raw)) {
        md = csvToMarkdown(raw);
      } else if (/<[a-z][\s\S]*>/i.test(raw)) {
        md = convertHtmlToMd(raw);
      } else {
        md = els.optCleanBlank.checked ? raw.replace(/\n{3,}/g, '\n\n').trim() : raw;
      }
    }
    els.mdOutputBox.value = md;
    updateToMdStats();
  }

  const debouncedToMd = debounce(runToMdConversion, INPUT_DEBOUNCE_MS);

  function updateToMdStats() {
    const text = els.mdOutputBox.value;
    const chars = text.length;
    const lines = text ? text.split(/\r?\n/).length : 0;
    els.toMdStats.textContent = `${chars.toLocaleString()}자 · ${lines.toLocaleString()}줄`;
  }

  // ---------- Markdown -> HTML Preview ----------
  // marked 옵션은 시작할 때 한 번만 설정합니다.
  if (typeof marked !== 'undefined') {
    marked.setOptions({ gfm: true, breaks: true });
  }

  // 반환값은 항상 정리(sanitize)된 HTML이라 미리보기·인쇄·내보내기에 그대로 써도 안전합니다.
  function renderMarkdownToHtml(md) {
    if (!md || !md.trim()) {
      return '<p class="text-slate-400">왼쪽에 마크다운을 입력하면 여기에 문서 미리보기가 표시됩니다.</p>';
    }
    const raw = (typeof marked !== 'undefined') ? marked.parse(md) : fallbackMdToHtml(md);
    return sanitizeHtml(raw);
  }

  function fallbackMdToHtml(md) {
    let html = escapeHtml(md);
    html = html.replace(/^### (.+)$/gm, '<h3>$1</h3>');
    html = html.replace(/^## (.+)$/gm, '<h2>$1</h2>');
    html = html.replace(/^# (.+)$/gm, '<h1>$1</h1>');
    html = html.replace(/^&gt; (.+)$/gm, '<blockquote>$1</blockquote>');
    html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/\*(.+?)\*/g, '<em>$1</em>');
    html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
    html = html.replace(/^- \[x\] (.+)$/gim, '<li><input type="checkbox" checked disabled> $1</li>');
    html = html.replace(/^- \[ \] (.+)$/gim, '<li><input type="checkbox" disabled> $1</li>');
    html = html.replace(/^- (.+)$/gm, '<li>$1</li>');
    html = html.replace(/(<li>.*<\/li>\n?)+/g, m => '<ul>' + m + '</ul>');
    html = html.replace(/\n\n+/g, '</p><p>');
    return '<p>' + html + '</p>';
  }

  function updateFromMdStats() {
    els.fromMdStats.textContent = `${els.mdInputBox.value.length.toLocaleString()}자`;
  }

  function runFromMdPreview() {
    debouncedFromMd.cancel();
    const md = els.mdInputBox.value;
    els.mdPreviewBox.innerHTML = renderMarkdownToHtml(md);
    updateFromMdStats();
  }

  const debouncedFromMd = debounce(runFromMdPreview, INPUT_DEBOUNCE_MS);

  // ---------- Tab & Mode Switching ----------
  function switchTab(tab) {
    state.activeTab = tab;
    const isToMd = tab === 'toMd';
    els.panelToMd.classList.toggle('hidden', !isToMd);
    els.panelFromMd.classList.toggle('hidden', isToMd);

    const activeClasses = ['bg-white', 'dark:bg-slate-700', 'text-blue-600', 'dark:text-blue-300', 'shadow-sm'];
    const inactiveClasses = ['text-slate-600', 'dark:text-slate-400'];

    if (isToMd) {
      els.tabToMd.classList.add(...activeClasses);
      els.tabToMd.classList.remove(...inactiveClasses);
      els.tabFromMd.classList.remove(...activeClasses);
      els.tabFromMd.classList.add(...inactiveClasses);
    } else {
      els.tabFromMd.classList.add(...activeClasses);
      els.tabFromMd.classList.remove(...inactiveClasses);
      els.tabToMd.classList.remove(...activeClasses);
      els.tabToMd.classList.add(...inactiveClasses);
      runFromMdPreview();
    }
  }

  function switchInputMode(mode) {
    state.inputMode = mode;
    const isRich = mode === 'rich';
    els.richPasteBox.classList.toggle('hidden', !isRich);
    els.rawInputBox.classList.toggle('hidden', isRich);

    const active = ['bg-white', 'dark:bg-slate-700', 'text-slate-900', 'dark:text-white', 'shadow-sm', 'font-semibold'];
    const inactive = ['text-slate-600', 'dark:text-slate-400', 'font-medium'];

    if (isRich) {
      els.modeRichPaste.classList.add(...active);
      els.modeRichPaste.classList.remove(...inactive);
      els.modeRawInput.classList.remove(...active);
      els.modeRawInput.classList.add(...inactive);
      els.toMdInputLabel.textContent = '원본 문서 (웹·노션·워드에서 복사해 붙여넣기)';
    } else {
      els.modeRawInput.classList.add(...active);
      els.modeRawInput.classList.remove(...inactive);
      els.modeRichPaste.classList.remove(...active);
      els.modeRichPaste.classList.add(...inactive);
      els.toMdInputLabel.textContent = 'HTML / CSV / 일반 텍스트 코드 입력';
    }
    runToMdConversion();
  }

  // ---------- File Handlers ----------
  async function handleToMdFile(file) {
    if (!file) return;
    const name = file.name;
    const ext = name.split('.').pop().toLowerCase();
    els.toMdFileName.textContent = name;
    els.exportFileName.value = name.replace(/\.[^/.]+$/, '');

    try {
      if (ext === 'docx') {
        // mammoth는 크기가 커서 .docx 파일을 고를 때만 불러옵니다.
        if (typeof mammoth === 'undefined') {
          showToast('Word 변환 도구를 준비하는 중...');
          try {
            await loadScriptOnce(MAMMOTH_SRC);
          } catch (e) { /* handled below */ }
          if (typeof mammoth === 'undefined') {
            showToast('Word 변환 라이브러리를 불러오지 못했습니다.');
            return;
          }
        }
        const arrayBuffer = await file.arrayBuffer();
        const result = await mammoth.convertToHtml({ arrayBuffer });
        switchInputMode('rich');
        els.richPasteBox.innerHTML = sanitizeHtml(result.value);
        runToMdConversion();
        saveHistory(name, els.mdOutputBox.value);
        showToast('Word(.docx) 파일을 마크다운으로 변환했습니다.');
      } else {
        const text = await file.text();
        if (ext === 'html' || ext === 'htm') {
          switchInputMode('raw');
          els.rawInputBox.value = text;
        } else if (ext === 'csv') {
          switchInputMode('raw');
          els.rawInputBox.value = text;
        } else {
          switchInputMode('raw');
          els.rawInputBox.value = text;
        }
        runToMdConversion();
        saveHistory(name, els.mdOutputBox.value);
        showToast(`${name} 변환 완료!`);
      }
    } catch (err) {
      showToast('파일을 읽는 중 오류가 발생했습니다.');
    }
  }

  async function handleFromMdFile(file) {
    if (!file) return;
    try {
      const text = await file.text();
      els.mdInputBox.value = text;
      els.exportFileName.value = file.name.replace(/\.[^/.]+$/, '');
      runFromMdPreview();
      showToast(`${file.name} 불러오기 완료`);
    } catch (err) {
      showToast('파일을 읽을 수 없습니다.');
    }
  }

  // ---------- Standalone Document Exports ----------
  function buildStyledHtmlDoc(title, bodyHtml) {
    return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(title)}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif; max-width: 780px; margin: 40px auto; padding: 0 20px; color: #1e293b; line-height: 1.7; }
  h1 { font-size: 1.8rem; border-bottom: 1px solid #cbd5e1; padding-bottom: 0.4rem; }
  h2 { font-size: 1.4rem; border-bottom: 1px solid #e2e8f0; padding-bottom: 0.3rem; margin-top: 1.6rem; }
  table { width: 100%; border-collapse: collapse; margin: 1rem 0; }
  th, td { border: 1px solid #cbd5e1; padding: 8px 12px; text-align: left; }
  th { background: #f1f5f9; }
  blockquote { border-left: 4px solid #2563eb; padding: 6px 14px; background: #f8fafc; margin: 1rem 0; color: #475569; }
  code { background: #f1f5f9; padding: 2px 6px; border-radius: 4px; font-family: Menlo, Consolas, monospace; font-size: 0.9em; }
  pre { background: #0f172a; color: #f8fafc; padding: 14px; border-radius: 8px; overflow-x: auto; }
  pre code { background: transparent; color: inherit; padding: 0; }
</style>
</head>
<body>
${bodyHtml}
</body>
</html>`;
  }

  // ---------- Samples ----------
  const SAMPLES = {
    rich: `<h1>2026년 4분기 업무 점검 회의록</h1>
<p><strong>일시:</strong> 2026년 12월 15일 · <strong>참석자:</strong> 팀 전체</p>
<h2>주요 안건</h2>
<ul>
  <li>아이폰용 <strong>마크다운 변환 PWA</strong> 배포 및 테스트</li>
  <li>문서 자동화 파이프라인 점검</li>
</ul>
<table>
  <thead><tr><th>항목</th><th>담당</th><th>상태</th></tr></thead>
  <tbody>
<tr><td>문서 → MD 변환</td><td>개발팀</td><td>완료</td></tr>
<tr><td>PDF / Word 내보내기</td><td>개발팀</td><td>완료</td></tr>
  </tbody>
</table>
<blockquote>Safari에서 '홈 화면에 추가'를 누르면 일반 앱처럼 실행됩니다.</blockquote>`,

    html: `<h2>월간 지출 요약</h2>
<p>이번 달 주요 구독 서비스 내역입니다. 자세한 내용은 <a href="https://example.com">대시보드</a>에서 확인하세요.</p>
<ul>
  <li>클라우드 스토리지: <strong>$9.99</strong></li>
  <li>생산성 앱: <em>무료 (PWA 자체 호스팅)</em></li>
</ul>`,

    csv: `구분,지원 포맷,변환 방향,비고
문서 → MD,HTML / DOCX / CSV,마크다운(.md),서식과 표 자동 유지
MD → PDF,Markdown(.md),PDF 문서,아이폰 인쇄로 한글 완벽 지원
MD → Word,Markdown(.md),Word(.doc),표와 제목 서식 유지`
  };

  const INITIAL_MD_PREVIEW = `# 아이폰용 MD 변환기 가이드

이 앱은 **문서 → 마크다운** 및 **마크다운 → PDF · Word · HTML** 양방향 변환을 지원합니다.

## 주요 기능
- [x] 웹·노션·워드에서 복사한 서식을 그대로 붙여넣어 \`.md\` 변환
- [x] \`.docx\`, \`.html\`, \`.csv\` 파일 업로드 변환
- [x] 한글 깨짐 없는 **PDF 저장** 및 **Word(.doc)** 내보내기

| 변환 방향 | 입력 포맷 | 출력 포맷 |
| --- | --- | --- |
| 문서 → MD | HTML, DOCX, CSV, 서식 텍스트 | Markdown (.md) |
| MD → 문서 | Markdown (.md) | PDF, Word (.doc), HTML |

> 상단의 **아이폰 설치** 버튼을 눌러 홈 화면 추가 방법을 확인해 보세요.`;

  // ---------- Event Listeners ----------
  els.btnTheme.addEventListener('click', () => {
    applyTheme(!document.documentElement.classList.contains('dark'));
  });

  els.tabToMd.addEventListener('click', () => switchTab('toMd'));
  els.tabFromMd.addEventListener('click', () => switchTab('fromMd'));

  els.modeRichPaste.addEventListener('click', () => switchInputMode('rich'));
  els.modeRawInput.addEventListener('click', () => switchInputMode('raw'));

  // 입력 중에는 200ms 디바운스, 옵션 변경은 즉시 변환
  els.richPasteBox.addEventListener('input', debouncedToMd);
  els.rawInputBox.addEventListener('input', debouncedToMd);

  // 서식 붙여넣기: 붙여 넣는 HTML을 먼저 정리한 뒤 넣습니다.
  els.richPasteBox.addEventListener('paste', (e) => {
    const cd = e.clipboardData;
    if (!cd) return;
    const html = cd.getData('text/html');
    if (!html) return; // 일반 텍스트·이미지는 기본 동작 그대로
    const clean = sanitizeHtml(html);
    e.preventDefault();
    let inserted = false;
    try {
      inserted = document.execCommand('insertHTML', false, clean);
    } catch (err) { inserted = false; }
    if (!inserted) {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        const range = sel.getRangeAt(0);
        range.deleteContents();
        const frag = range.createContextualFragment(clean);
        const last = frag.lastChild;
        range.insertNode(frag);
        if (last) {
          range.setStartAfter(last);
          range.collapse(true);
          sel.removeAllRanges();
          sel.addRange(range);
        }
      } else {
        els.richPasteBox.insertAdjacentHTML('beforeend', clean);
      }
    }
    debouncedToMd();
  });
  els.optGfm.addEventListener('change', runToMdConversion);
  els.optCleanBlank.addEventListener('change', runToMdConversion);
  els.mdOutputBox.addEventListener('input', updateToMdStats);
  // 결과 칸을 직접 고치기 시작하면, 대기 중인 자동 변환이 덮어쓰지 않도록 먼저 끝냅니다.
  els.mdOutputBox.addEventListener('focus', () => debouncedToMd.flush());

  els.fileInputToMd.addEventListener('change', (e) => {
    if (e.target.files && e.target.files[0]) {
      handleToMdFile(e.target.files[0]);
      e.target.value = '';
    }
  });

  els.btnClearToMd.addEventListener('click', () => {
    els.richPasteBox.innerHTML = '';
    els.rawInputBox.value = '';
    els.mdOutputBox.value = '';
    els.toMdFileName.textContent = 'HTML, DOCX, CSV, TXT 지원';
    updateToMdStats();
    showToast('입력 내용을 지웠습니다.');
  });

  document.querySelectorAll('.sample-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const type = btn.getAttribute('data-sample');
      if (type === 'rich') {
        switchInputMode('rich');
        els.richPasteBox.innerHTML = sanitizeHtml(SAMPLES.rich);
      } else if (type === 'html') {
        switchInputMode('raw');
        els.rawInputBox.value = SAMPLES.html;
      } else if (type === 'csv') {
        switchInputMode('raw');
        els.rawInputBox.value = SAMPLES.csv;
      }
      runToMdConversion();
      showToast('샘플 데이터를 불러왔습니다.');
    });
  });

  els.btnCopyMd.addEventListener('click', () => {
    debouncedToMd.flush();
    copyText(els.mdOutputBox.value);
    saveHistory('복사한 마크다운', els.mdOutputBox.value);
  });

  els.btnDownloadMd.addEventListener('click', () => {
    debouncedToMd.flush();
    const md = els.mdOutputBox.value;
    if (!md.trim()) { showToast('저장할 마크다운이 없습니다.'); return; }
    const fname = (els.exportFileName.value.trim() || 'converted') + '.md';
    downloadBlob(md, fname, 'text/markdown;charset=utf-8');
    saveHistory(fname, md);
    showToast(`${fname} 저장을 시작했습니다.`);
  });

  els.btnShareMd.addEventListener('click', async () => {
    debouncedToMd.flush();
    const md = els.mdOutputBox.value;
    if (!md.trim()) { showToast('공유할 내용이 없습니다.'); return; }
    const fname = (els.exportFileName.value.trim() || 'converted') + '.md';
    try {
      if (navigator.share) {
        const file = new File([md], fname, { type: 'text/markdown' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({ title: fname, files: [file] });
          return;
        }
        await navigator.share({ title: fname, text: md });
        return;
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
    copyText(md);
  });

  els.btnSendToPreview.addEventListener('click', () => {
    debouncedToMd.flush();
    const md = els.mdOutputBox.value;
    if (!md.trim()) { showToast('보낼 마크다운 내용이 없습니다.'); return; }
    els.mdInputBox.value = md;
    switchTab('fromMd');
    showToast('미리보기·내보내기 탭으로 보냈습니다.');
  });

  // Tab 2 Events
  els.fileInputFromMd.addEventListener('change', (e) => {
    if (e.target.files && e.target.files[0]) {
      handleFromMdFile(e.target.files[0]);
      e.target.value = '';
    }
  });

  els.mdInputBox.addEventListener('input', () => {
    updateFromMdStats();
    debouncedFromMd();
  });

  els.btnClearFromMd.addEventListener('click', () => {
    els.mdInputBox.value = '';
    runFromMdPreview();
    showToast('마크다운 입력을 지웠습니다.');
  });

  document.querySelectorAll('.md-tool-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const snippet = btn.getAttribute('data-md-insert').replace(/\\n/g, '\n');
      const ta = els.mdInputBox;
      const start = ta.selectionStart || 0;
      const end = ta.selectionEnd || 0;
      ta.value = ta.value.slice(0, start) + snippet + ta.value.slice(end);
      ta.focus();
      ta.setSelectionRange(start + snippet.length, start + snippet.length);
      runFromMdPreview();
    });
  });

  els.btnExportPdf.addEventListener('click', () => {
    const md = els.mdInputBox.value;
    if (!md.trim()) { showToast('변환할 마크다운이 없습니다.'); return; }
    els.printArea.innerHTML = renderMarkdownToHtml(md);
    window.print();
  });

  els.btnExportWord.addEventListener('click', () => {
    const md = els.mdInputBox.value;
    if (!md.trim()) { showToast('변환할 마크다운이 없습니다.'); return; }
    const title = els.exportFileName.value.trim() || '변환문서';
    const htmlDoc = '\ufeff' + buildStyledHtmlDoc(title, renderMarkdownToHtml(md));
    downloadBlob(htmlDoc, `${title}.doc`, 'application/msword;charset=utf-8');
    showToast(`${title}.doc 저장 완료`);
  });

  els.btnExportHtml.addEventListener('click', () => {
    const md = els.mdInputBox.value;
    if (!md.trim()) { showToast('변환할 마크다운이 없습니다.'); return; }
    const title = els.exportFileName.value.trim() || '변환문서';
    const htmlDoc = buildStyledHtmlDoc(title, renderMarkdownToHtml(md));
    downloadBlob(htmlDoc, `${title}.html`, 'text/html;charset=utf-8');
    showToast(`${title}.html 저장 완료`);
  });

  els.btnCopyHtml.addEventListener('click', () => {
    const md = els.mdInputBox.value;
    if (!md.trim()) { showToast('복사할 내용이 없습니다.'); return; }
    copyText(renderMarkdownToHtml(md));
  });

  // Modals
  els.btnInstallGuide.addEventListener('click', () => els.installModal.classList.remove('hidden'));
  els.btnCloseInstall.addEventListener('click', () => els.installModal.classList.add('hidden'));
  els.btnConfirmInstall.addEventListener('click', () => els.installModal.classList.add('hidden'));
  els.installModal.addEventListener('click', (e) => {
    if (e.target === els.installModal) els.installModal.classList.add('hidden');
  });

  els.btnHistory.addEventListener('click', () => {
    renderHistory();
    els.historyModal.classList.remove('hidden');
  });
  els.btnCloseHistory.addEventListener('click', () => els.historyModal.classList.add('hidden'));
  els.historyModal.addEventListener('click', (e) => {
    if (e.target === els.historyModal) els.historyModal.classList.add('hidden');
  });

  els.btnClearHistory.addEventListener('click', () => {
    state.history = [];
    try { localStorage.removeItem('md_pwa_history'); } catch (e) { /* ignore */ }
    renderHistory();
    showToast('변환 기록을 모두 삭제했습니다.');
  });

  els.historyList.addEventListener('click', (e) => {
    const btn = e.target.closest('.history-item');
    if (!btn) return;
    const id = Number(btn.getAttribute('data-history-id'));
    const item = state.history.find(h => h.id === id);
    if (item) {
      els.mdInputBox.value = item.md;
      els.mdOutputBox.value = item.md;
      updateToMdStats();
      els.historyModal.classList.add('hidden');
      switchTab('fromMd');
      showToast('기록을 불러왔습니다.');
    }
  });

  // ---------- Init ----------
  initTheme();
  loadHistory();
  els.richPasteBox.innerHTML = sanitizeHtml(SAMPLES.rich);
  els.mdInputBox.value = INITIAL_MD_PREVIEW;
  runToMdConversion();
  runFromMdPreview();

  // ---------- Offline (Service Worker) ----------
  // https 또는 localhost에서 열렸을 때만 등록합니다. 두 번째 실행부터는 인터넷 없이 바로 열립니다.
  if ('serviceWorker' in navigator &&
      (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(() => { /* 오프라인 캐시 없이도 앱은 동작 */ });
    });
  }
})();
