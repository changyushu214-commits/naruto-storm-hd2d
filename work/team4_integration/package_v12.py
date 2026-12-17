#!/usr/bin/env python3
"""
package_v12.py — v12 packaging helpers (owned by @integration).

Provides:
  * InjectContext   — the object passed to every team's inject.py: `inject(html, ctx) -> html`
  * V12_RUNTIME_JS  — `window.V12` asset loader (Cache API + service worker on http(s),
                      lazy-decode data URIs in single-file mode, progressive fallback)
  * SW_JS           — service worker for GitHub Pages (cache-first for assets/)
  * finalize_html() — inserts data/runtime/team scripts before the main game <script>
  * write_pages() / write_single()

TEAM PLUGIN CONTRACT (work/teamN_xxx/inject.py)
------------------------------------------------
    def inject(html: str, ctx) -> str:
        ctx.mode              # 'pages' (GitHub Pages, external assets) | 'single' (Drive single file)
        ctx.team              # e.g. 'team9_vfx'
        ctx.team_dir          # Path to the team directory
        ctx.work_dir          # Path to the current build’s work directory
        ctx.add_asset(key, src, mime=None, single_src=None)
                              # src: Path | bytes. key e.g. 'stages/hokage_rock/far.webp'.
                              # pages: copied to dist/pages/assets/v12/<key>, loaded on demand + cached.
                              # single: embedded base64 (single_src: optional smaller variant).
        ctx.add_script(name, js_text)
                              # separate <script> placed BEFORE the main game script (ordered by
                              # team order then call order). Define globals (window.VFX_V12 = ...).
        ctx.must_replace(html, old, new, label)   # exact single-occurrence replace or raise
        ctx.webp(path_or_bytes, max_w=None, max_h=None, quality=82, lossless=False) -> bytes
        ctx.log(msg)
        return html           # modified html (hooks into the game must be guarded with
                              #   `typeof VFX_V12 !== 'undefined'` / `window.VFX_V12 &&` because the
                              #   audit runs only the main script in Node without your module).

    JS side (available to every team script and the game):
        V12.mode                        'pages' | 'single'
        V12.has(key) -> bool
        V12.url(key) -> string|null     URL (pages) or data: URI (single; built lazily)
        V12.image(key) -> HTMLImageElement|null   decoded image or null (kicks off load;
                                        caller draws old/fallback asset while null)
        V12.imageAsync(key) -> Promise<HTMLImageElement>
        V12.arrayBuffer(key) / V12.json(key) / V12.text(key) -> Promise
        V12.preload(prefixOrKeys) -> Promise   (e.g. V12.preload('stages/hokage_rock/'))
        V12.keys(prefix) -> string[]
        V12.progress() -> {loaded, failed, total}
        V12.onLoad(cb)                  cb(key) whenever an asset finishes loading
"""

from __future__ import annotations

import base64
import hashlib
import io
import json
import mimetypes
import re
import shutil
from pathlib import Path

MAIN_SCRIPT_MARKER = '<script>\n(() => {'   # start of the main game IIFE in build_game.py output

MIME_BY_EXT = {
    '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
    '.avif': 'image/avif', '.json': 'application/json', '.js': 'text/javascript',
    '.ogg': 'audio/ogg', '.opus': 'audio/ogg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav',
    '.m4a': 'audio/mp4', '.bin': 'application/octet-stream', '.txt': 'text/plain',
}

_KEY_RE = re.compile(r'^[A-Za-z0-9_\-./]+$')


class InjectContext:
    def __init__(self, mode: str, work_dir: Path, dist_dir: Path | None, version: str):
        assert mode in ('pages', 'single')
        self.mode = mode
        self.work_dir = Path(work_dir)
        self.dist_dir = Path(dist_dir) if dist_dir else None
        self.version = version
        self.team = None
        self.team_dir = None
        self.assets: dict[str, dict] = {}      # key -> {mime, bytes(len), sha, team, data(bytes)}
        self.scripts: list[tuple[str, str, str]] = []  # (team, name, js)
        self.tails: list[tuple[str, str, str]] = []    # (team, name, js) inside main IIFE
        self.logs: list[str] = []

    # ---- helpers for teams -------------------------------------------------
    def log(self, msg: str):
        line = f"[{self.mode}:{self.team}] {msg}"
        self.logs.append(line)
        print(line)

    @staticmethod
    def must_replace(text: str, old: str, new: str, label: str) -> str:
        n = text.count(old)
        if n != 1:
            raise RuntimeError(f"must_replace[{label}]: expected 1 occurrence, found {n}")
        return text.replace(old, new, 1)

    @staticmethod
    def webp(src, max_w=None, max_h=None, quality=82, lossless=False) -> bytes:
        from PIL import Image
        im = Image.open(io.BytesIO(src) if isinstance(src, (bytes, bytearray)) else str(src))
        im.load()
        if im.mode not in ('RGB', 'RGBA'):
            im = im.convert('RGBA')
        w, h = im.size
        scale = 1.0
        if max_w and w > max_w:
            scale = min(scale, max_w / w)
        if max_h and h > max_h:
            scale = min(scale, max_h / h)
        if scale < 1.0:
            im = im.resize((max(1, round(w * scale)), max(1, round(h * scale))), Image.LANCZOS)
        out = io.BytesIO()
        im.save(out, 'WEBP', quality=quality, lossless=lossless, method=6)
        return out.getvalue()

    def add_asset(self, key: str, src, mime: str | None = None, single_src=None) -> str:
        if not _KEY_RE.match(key) or '..' in key or key.startswith('/'):
            raise ValueError(f"bad asset key {key!r}")
        use = single_src if (self.mode == 'single' and single_src is not None) else src
        data = use if isinstance(use, (bytes, bytearray)) else Path(use).read_bytes()
        if mime is None:
            mime = MIME_BY_EXT.get(Path(key).suffix.lower()) or mimetypes.guess_type(key)[0] \
                or 'application/octet-stream'
        if key in self.assets and self.assets[key]['team'] != self.team:
            raise ValueError(f"asset key collision {key!r} ({self.assets[key]['team']} vs {self.team})")
        self.assets[key] = {
            'mime': mime, 'bytes': len(data), 'sha': hashlib.sha1(data).hexdigest()[:12],
            'team': self.team, 'data': bytes(data),
        }
        return key

    def add_script(self, name: str, js_text: str):
        if '</script' in js_text.lower():
            raise ValueError(f"script {name} contains '</script'")
        self.scripts.append((self.team, name, js_text))

    def add_main_tail(self, name: str, js_text: str):
        """JS inserted INSIDE the main game IIFE, right before its closing `})();` — can see and
        rebind IIFE-scoped functions (e.g. `const _f = drawProjectiles; drawProjectiles = function(c){...}`).
        Runs synchronously before the first frame. Wrap in try/catch and guard on your window.XXX_V12."""
        if '</script' in js_text.lower():
            raise ValueError(f"tail {name} contains '</script'")
        if '})();' in js_text:
            raise ValueError(f"tail {name} contains '}})();' (breaks audit main-IIFE hook); use '}}());'")
        self.tails.append((self.team, name, js_text))

    # ---- internal ----------------------------------------------------------
    def manifest(self) -> dict:
        return {k: {'u': f"assets/v12/{k}?v={v['sha']}", 'm': v['mime'], 'b': v['bytes']}
                for k, v in sorted(self.assets.items())}


V12_RUNTIME_JS = r"""
/* ===== V12 runtime asset loader (package_v12.py) ===== */
(function () {
  'use strict';
  var BOOT = window.__V12_BOOT__ || { mode: 'single', version: 'v12', manifest: {} };
  var MODE = BOOT.mode, MAN = BOOT.manifest || {};
  var EMB = null;            // single mode: key -> [mime, base64], parsed lazily from <template>
  function emb() {
    if (EMB) return EMB;
    EMB = {};
    try {
      var el = document.getElementById('v12-embed');
      if (el) { EMB = JSON.parse(el.innerHTML || '{}'); el.parentNode && el.parentNode.removeChild(el); }
    } catch (e) { console.warn('[V12] embed parse failed', e); EMB = {}; }
    return EMB;
  }
  var HTTP = /^https?:$/.test(location.protocol);
  var CACHE_NAME = 'storm-v12-assets-' + BOOT.version;
  var imgs = {}, pending = {}, dataUrls = {}, listeners = [];
  var stats = { loaded: 0, failed: 0 };
  function has(k) { return MODE === 'pages' ? !!MAN[k] : !!emb()[k]; }
  function keys(prefix) {
    var src = MODE === 'pages' ? MAN : emb();
    return Object.keys(src).filter(function (k) { return !prefix || k.indexOf(prefix) === 0; });
  }
  function mimeOf(k) { return MODE === 'pages' ? (MAN[k] && MAN[k].m) : (emb()[k] && emb()[k][0]); }
  function url(k) {
    if (MODE === 'pages') return MAN[k] ? MAN[k].u : null;
    if (dataUrls[k]) return dataUrls[k];
    var e = emb()[k]; if (!e) return null;
    return (dataUrls[k] = 'data:' + e[0] + ';base64,' + e[1]);
  }
  function fire(k) { for (var i = 0; i < listeners.length; i++) { try { listeners[i](k); } catch (e) {} } }
  function fetchCached(u) {
    if (!HTTP || !window.caches || !window.fetch) return window.fetch ? fetch(u) : Promise.reject(new Error('no fetch'));
    return caches.open(CACHE_NAME).then(function (c) {
      return c.match(u).then(function (hit) {
        if (hit) return hit;
        return fetch(u).then(function (r) { if (r.ok) c.put(u, r.clone()).catch(function () {}); return r; });
      });
    }).catch(function () { return fetch(u); });
  }
  function b64ToBuf(b64) {
    var bin = atob(b64), n = bin.length, out = new Uint8Array(n);
    for (var i = 0; i < n; i++) out[i] = bin.charCodeAt(i);
    return out.buffer;
  }
  function arrayBuffer(k) {
    if (MODE !== 'pages') { var e = emb()[k]; return e ? Promise.resolve(b64ToBuf(e[1])) : Promise.reject(new Error('V12 missing ' + k)); }
    var u = url(k); if (!u) return Promise.reject(new Error('V12 missing ' + k));
    return fetchCached(u).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + k); return r.arrayBuffer(); });
  }
  function text(k) {
    return arrayBuffer(k).then(function (b) { return new TextDecoder('utf-8').decode(b); });
  }
  function json(k) { return text(k).then(JSON.parse); }
  function imageAsync(k) {
    if (imgs[k]) return Promise.resolve(imgs[k]);
    if (pending[k]) return pending[k];
    var u = url(k);
    if (!u) return Promise.reject(new Error('V12 missing ' + k));
    pending[k] = new Promise(function (res, rej) {
      var im = new Image();
      im.decoding = 'async';
      var done = function () {
        var p = im.decode ? im.decode().catch(function () {}) : Promise.resolve();
        p.then(function () { imgs[k] = im; stats.loaded++; delete pending[k]; fire(k); res(im); });
      };
      var fail = function (err) { stats.failed++; delete pending[k]; rej(err || new Error('V12 image failed ' + k)); };
      im.onload = done;
      if (MODE === 'pages' && HTTP && window.caches && window.URL && URL.createObjectURL) {
        fetchCached(u).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob(); })
          .then(function (b) { im.onerror = function () { fail(); }; im.src = URL.createObjectURL(b); })
          .catch(function () { im.onerror = function () { fail(); }; im.src = u; });
      } else {
        im.onerror = function () { fail(); };
        im.src = u;
      }
    });
    pending[k].catch(function () {});
    return pending[k];
  }
  function image(k) {
    var im = imgs[k];
    if (im) return im;
    if (!pending[k] && has(k)) imageAsync(k).catch(function (e) { console.warn('[V12]', e && e.message); });
    return null;
  }
  function preload(arg) {
    var list = Array.isArray(arg) ? arg : keys(arg || '');
    return Promise.all(list.map(function (k) {
      var m = mimeOf(k) || '';
      return (m.indexOf('image/') === 0 ? imageAsync(k) : arrayBuffer(k)).catch(function () { return null; });
    }));
  }
  function total() { return keys('').length; }
  window.V12 = {
    mode: MODE, version: BOOT.version, has: has, keys: keys, url: url, image: image,
    imageAsync: imageAsync, arrayBuffer: arrayBuffer, json: json, text: text, preload: preload,
    progress: function () { return { loaded: stats.loaded, failed: stats.failed, total: total() }; },
    onLoad: function (cb) { if (typeof cb === 'function') listeners.push(cb); },
    modules: {}
  };
  if (MODE === 'pages' && HTTP && 'serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function (e) { console.warn('[V12] sw', e && e.message); });
    });
  }
})();
"""

SW_JS = r"""/* NARUTO STORM HD-2D v12 service worker — cache-first HD assets, network-first page */
const VERSION = '__VERSION__';
const ASSET_CACHE = 'storm-v12-assets-' + VERSION;
const PAGE_CACHE = 'storm-v12-page-' + VERSION;
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(PAGE_CACHE).then((c) => c.addAll(['./', './index.html']).catch(() => {})).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('storm-v12-') && k !== ASSET_CACHE && k !== PAGE_CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.includes('/assets/v12/')) {
    e.respondWith(caches.open(ASSET_CACHE).then((c) => c.match(req).then((hit) => hit || fetch(req).then((r) => { if (r.ok) c.put(req, r.clone()); return r; }))));
  } else if (req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('.html')) {
    e.respondWith(fetch(req).then((r) => { const cp = r.clone(); caches.open(PAGE_CACHE).then((c) => c.put(req, cp)); return r; }).catch(() => caches.match(req).then((m) => m || caches.match('./index.html'))));
  }
});
"""


def _script_tag(label: str, js: str) -> str:
    return f"<script>/* v12:{label} */\n{js}\n</script>\n"


def finalize_html(html: str, ctx: InjectContext) -> str:
    """Insert boot data + V12 runtime + team scripts right before the main game script."""
    if html.count(MAIN_SCRIPT_MARKER) != 1:
        raise RuntimeError(f"main script marker found {html.count(MAIN_SCRIPT_MARKER)}x (expected 1)")
    boot = {'mode': ctx.mode, 'version': ctx.version,
            'manifest': ctx.manifest() if ctx.mode == 'pages' else {}}
    parts = []
    if ctx.mode == 'single' and ctx.assets:
        emb = {k: [v['mime'], base64.b64encode(v['data']).decode('ascii')] for k, v in sorted(ctx.assets.items())}
        # Non-<script> container: keeps audit's "largest <script>" = main game script, and the
        # base64 payload stays inert text until V12 first needs it (lazy decode).
        parts.append('<template id="v12-embed">' + json.dumps(emb, separators=(',', ':')) + '</template>\n')
    parts.append(_script_tag('boot', 'window.__V12_BOOT__ = ' + json.dumps(boot, separators=(',', ':')) + ';'))
    parts.append(_script_tag('runtime', V12_RUNTIME_JS))
    for team, name, js in ctx.scripts:
        parts.append(_script_tag(f"{team}/{name}", js))
    html = html.replace(MAIN_SCRIPT_MARKER, ''.join(parts) + MAIN_SCRIPT_MARKER, 1)
    # Main-IIFE tails: team glue + integration glue, before the main script's closing `})();`
    tails = list(ctx.tails) + [('team4_integration', 'glue', INTEGRATION_GLUE_JS)]
    start = html.index(MAIN_SCRIPT_MARKER)
    end = html.index('</script>', start)
    close = html.rfind('})();', start, end)
    if close < 0:
        raise RuntimeError("main IIFE closing `})();` not found")
    tail_js = ''.join(f"\n  /* v12-tail:{t}/{n} */\n  try {{\n{js}\n  }} catch (e) {{ console.warn('[V12] tail {t}/{n}', e); }}\n"
                      for t, n, js in tails)
    html = html[:close] + tail_js + html[close:]
    return html


INTEGRATION_GLUE_JS = r"""
    // Drive VFX_V12 from the synced battle.ambientTick (works offline, online host AND guest),
    // drawn in world space right after projectiles. No-op unless the vfx module is loaded and
    // has not wired itself (VFX_V12.__selfWired).
    if (typeof drawProjectiles === 'function') {
      const _v12dp = drawProjectiles; let _v12T = -1, _v12Warn = false;
      drawProjectiles = function (c) {
        _v12dp.apply(this, arguments);
        const V = window.VFX_V12;
        if (!V || V.__selfWired || typeof battle === 'undefined' || !battle) return;
        try {
          if (V.fighters && V.__v12Battle !== battle) { V.__v12Battle = battle; V.fighters(() => (battle ? [battle.p1, battle.p2] : [])); }
          const t = battle.ambientTick | 0;
          if (_v12T < 0 || t < _v12T || t - _v12T > 8) _v12T = t - 1;
          while (_v12T < t) { V.update(); _v12T++; }
          V.draw(c);
        } catch (e) { if (!_v12Warn) { _v12Warn = true; console.warn('[V12] vfx glue', e); } }
      };
    }
"""


def write_pages(html: str, ctx: InjectContext, dist_dir: Path) -> dict:
    dist_dir = Path(dist_dir)
    if dist_dir.exists():
        shutil.rmtree(dist_dir)
    (dist_dir / 'assets' / 'v12').mkdir(parents=True)
    total = 0
    for k, v in ctx.assets.items():
        p = dist_dir / 'assets' / 'v12' / k
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(v['data'])
        total += v['bytes']
    (dist_dir / 'index.html').write_text(html, encoding='utf-8')
    (dist_dir / 'sw.js').write_text(SW_JS.replace('__VERSION__', ctx.version), encoding='utf-8')
    (dist_dir / '.nojekyll').write_text('', encoding='utf-8')
    (dist_dir / 'assets' / 'v12' / 'manifest.json').write_text(
        json.dumps(ctx.manifest(), indent=1, ensure_ascii=False), encoding='utf-8')
    return {'index_bytes': len(html.encode('utf-8')), 'assets_bytes': total, 'asset_count': len(ctx.assets)}


def write_single(html: str, out_path: Path) -> dict:
    Path(out_path).write_text(html, encoding='utf-8')
    return {'bytes': len(html.encode('utf-8'))}
