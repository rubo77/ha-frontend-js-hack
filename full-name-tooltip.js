// full-name-tooltip.js — adds a native hover tooltip with the full entity
// name and entity_id to names truncated with "…" in tile cards and badges.
// Loaded via frontend.extra_module_url, served at /local/full-name-tooltip.js.

(() => {
  'use strict';

  // Sections views nest cards up to ~9 shadow roots deep; keep headroom.
  const MAX_DEPTH = 14;
  const observedRoots = new WeakSet();
  let scanQueued = false;

  const isTruncated = (el) =>
    !!el && el.scrollWidth > el.clientWidth + 1;

  // Walk up across shadow boundaries until a card/badge element exposes
  // its entity via _config.entity (tile card, entity badge) or a stateObj.
  function findEntityId(el) {
    let node = el;
    for (let depth = 0; node && depth < MAX_DEPTH; depth++) {
      const cfg = node._config ?? node.config;
      if (cfg?.entity) return cfg.entity;
      const so = node._stateObj ?? node.stateObj;
      if (so?.entity_id) return so.entity_id;
      node = node.parentNode ?? node.getRootNode?.().host;
    }
    return null;
  }

  // Cards overlay their text with a .background click layer — the element
  // under the cursor is never the span, so the title must sit on the card
  // host. Shadow DOM blocks closest(), so climb via getRootNode().host.
  function cardHost(el) {
    let node = el;
    for (let depth = 0; node && depth < MAX_DEPTH; depth++) {
      if (node.tagName === 'HUI-TILE-CARD' || node.tagName === 'HUI-ENTITY-BADGE') return node;
      node = node.parentNode ?? node.getRootNode?.().host;
    }
    return null;
  }

  function setTitle(el, text) {
    const host = cardHost(el) ?? el;
    const entityId = findEntityId(el);
    const title = entityId ? `${text} (${entityId})` : text;
    if (host.title !== title) host.title = title;
  }

  function clearTitle(el) {
    const host = cardHost(el) ?? el;
    if (host.title) host.title = '';
  }

  // ha-tile-info: .primary/.secondary hold <span> with text-overflow: ellipsis
  function scanTileInfo(info) {
    let truncated = null;
    for (const sel of ['.primary', '.secondary']) {
      const container = info.querySelector(sel);
      const span = container?.querySelector('span') ?? container;
      if (span && isTruncated(span)) {
        truncated = span;
        break; // primary wins over secondary
      }
    }
    if (truncated) {
      const text = truncated.textContent.trim();
      if (text) return setTitle(truncated, text);
    }
    clearTitle(info);
  }

  // hui-entity-badge: the name text truncates inside <ha-badge>
  function scanEntityBadge(badge) {
    const haBadge = badge.shadowRoot?.querySelector('ha-badge');
    if (!haBadge) return;
    if (isTruncated(haBadge)) {
      const text = haBadge.textContent.trim();
      if (text) setTitle(haBadge, text);
    } else {
      clearTitle(haBadge);
    }
  }

  function scan(root) {
    root.querySelectorAll('ha-tile-info').forEach(scanTileInfo);
    root.querySelectorAll('hui-entity-badge').forEach(scanEntityBadge);
  }

  // Walk the tree, attach an observer to each root once, and scan every
  // time — document stays in observedRoots so an early return here would
  // skip all rescans after the initial one.
  function observe(root, depth = 0) {
    if (!root || depth > MAX_DEPTH) return;
    if (!observedRoots.has(root)) {
      observedRoots.add(root);
      new MutationObserver(scheduleScan).observe(root, {
        childList: true,
        subtree: true,
        characterData: true,
      });
    }
    scan(root);
    root.querySelectorAll('*').forEach((el) => {
      if (el.shadowRoot) observe(el.shadowRoot, depth + 1);
    });
  }

  function scheduleScan() {
    if (scanQueued) return;
    scanQueued = true;
    requestAnimationFrame(() => {
      scanQueued = false;
      observe(document, 0);
    });
  }

  // Rescan after layout changes (sidebar, grid resize) — truncation shifts.
  window.addEventListener('resize', scheduleScan);

  observe(document, 0);
})();
