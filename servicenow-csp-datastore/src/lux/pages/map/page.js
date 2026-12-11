import {html, css, nothing} from 'lit';
import {customElement} from 'lit/decorators.js';
import {styleMap} from 'lit/directives/style-map.js';
import {
  AIUXElement,
  decorators,
  aiuxFetch
} from '@servicenow/aiux/aiux-components-core';
import {i18n} from '@servicenow/aiux/aiux-services';
import '@servicenow/aiux/aiux-components-coe-node-map';
import {extensions} from '@servicenow/aiux/aiux-components-coe-node-map';
import '@servicenow/aiux/aiux-components-empty-state-content';
import '@servicenow/aiux/aiux-components-tabs';
import {icon} from '@servicenow/aiux/aiux-directive-icon';

const {acl, global} = decorators;

const GRAPH_URL = '/api/x_snc_csp_store/csp/v1/graph';
const INSPECT_URL = '/api/x_snc_csp_store/csp/v1/crafts/inspect';

// Two clicks on the same node within this many milliseconds open it.
const DOUBLE_CLICK_MS = 450;

const NODE_TYPES = ['person', 'memory', 'craft'];
const EDGE_TYPES = ['published', 'used', 'derived', 'replaced'];

// Map height: the viewport minus the shell header and the page padding.
const MAP_HEIGHT = 'calc(100vh - 7.5rem)';

// Text color of each node type and relation, matching the status colors used on the map.
const NODE_COLOR = {
  person: 'text-info',
  memory: 'text-success',
  craft: 'text-base-content',
  store: 'text-base-content'
};
const STATUS_ICON = {warning: 'triangle-exclamation', error: 'circle-close'};
const EDGE_COLOR = {
  published: 'text-info',
  used: 'text-text-secondary',
  derived: 'text-success',
  replaced: 'text-warning'
};

const NODE_ICON = {
  person: 'circle-user',
  memory: 'lightbulb',
  craft: 'puzzle',
  store: 'folder'
};

// Edge lineStyle per type (the label is localized where the edge is built).
const EDGE_LINE = {
  published: 'solid',
  used: 'dotted',
  derived: 'solid',
  replaced: 'dotted',
  contains: 'dotted'
};

@acl([{roles: ['x_snc_csp_store.reader']}])
@global(false)
@customElement('x-snc-csp-store-map-page')
export default class MapPage extends AIUXElement {
  static properties = {
    _loading: {state: true},
    _error: {state: true},
    _data: {state: true},
    _nodes: {state: true},
    _edges: {state: true},
    _nodeTypes: {state: true},
    _edgeTypes: {state: true},
    _showStores: {state: true},
    _storeFilter: {state: true},
    _selectedId: {state: true},
    _focusId: {state: true},
    _filtersOpen: {state: true},
    _legendOpen: {state: true},
    _modalId: {state: true},
    _modalTab: {state: true},
    _inspect: {state: true}
  };

  // Layout, color and spacing come from DaisyUI + Tailwind classes in the template.
  static styles = css`
    :host {
      display: block;
    }
  `;

  constructor() {
    super();
    this._loading = true;
    this._error = false;
    this._data = null;
    this._nodes = [];
    this._edges = [];
    this._nodeTypes = {person: true, memory: true, craft: true};
    this._edgeTypes = {
      published: true,
      used: true,
      derived: true,
      replaced: true
    };
    this._showStores = false;
    this._storeFilter = '';
    this._selectedId = '';
    this._focusId = '';
    this._filtersOpen = false;
    this._legendOpen = false;
    this._modalId = '';
    this._modalTab = 'content';
    this._inspect = null;
    this._lastClick = {id: '', t: 0};
    this._index = {};
  }

  firstUpdated() {
    document.title = i18n.getMessage('CSP map');
    this._load();
  }

  async _load() {
    this._loading = true;
    this._error = false;
    try {
      const resp = await aiuxFetch(GRAPH_URL, {
        headers: {Accept: 'application/json'}
      });
      if (!resp.ok) {
        throw new Error('HTTP ' + resp.status);
      }
      this._data = await resp.json();
      this._recompute();
    } catch (e) {
      this._error = true;
    } finally {
      this._loading = false;
    }
  }

  // ---- graph building --------------------------------------------------

  _recompute() {
    const d = this._data;
    if (!d) {
      this._nodes = [];
      this._edges = [];
      return;
    }
    const nt = this._nodeTypes;
    const et = this._edgeTypes;
    const sf = this._storeFilter;
    const index = {crafts: {}, people: {}, stores: {}};
    for (const c of d.crafts) {
      index.crafts[c.key] = c;
    }
    for (const p of d.people) {
      index.people[p.id] = p;
    }
    for (const s of d.stores) {
      index.stores[s.path] = s;
    }
    this._index = index;

    const craftVisible = {};
    for (const c of d.crafts) {
      if (nt[c.type] && (!sf || c.store === sf)) {
        craftVisible[c.key] = true;
      }
    }

    const maxUse = d.used.reduce((m, u) => Math.max(m, u.count), 1);
    const edges = [];
    const personUsed = {};
    if (nt.person) {
      if (et.published) {
        for (const e of d.published) {
          if (craftVisible[e.craft]) {
            personUsed[e.person] = true;
            edges.push({
              id: `pub:${e.person}:${e.craft}`,
              source: `p:${e.person}`,
              target: `c:${e.craft}`,
              relation: i18n.getMessage('published'),
              lineStyle: EDGE_LINE.published,
              status: 'info',
              kind: 'published'
            });
          }
        }
      }
      if (et.used) {
        for (const e of d.used) {
          if (craftVisible[e.craft]) {
            personUsed[e.person] = true;
            const thickness =
              maxUse > 1 ? 1 + Math.round((4 * (e.count - 1)) / (maxUse - 1)) : 1;
            edges.push({
              id: `use:${e.person}:${e.craft}`,
              source: `p:${e.person}`,
              target: `c:${e.craft}`,
              relation: i18n.getMessage('used'),
              lineStyle: EDGE_LINE.used,
              thickness,
              kind: 'used',
              count: e.count,
              lastUsed: e.last_used
            });
          }
        }
      }
    }
    if (et.derived) {
      for (const e of d.derived) {
        if (craftVisible[e.from] && craftVisible[e.to]) {
          edges.push({
            id: `der:${e.from}:${e.to}`,
            source: `c:${e.from}`,
            target: `c:${e.to}`,
            relation: i18n.getMessage('derived from'),
            lineStyle: EDGE_LINE.derived,
            status: 'success',
            kind: 'derived'
          });
        }
      }
    }
    if (et.replaced) {
      for (const e of d.replaced) {
        if (craftVisible[e.from] && craftVisible[e.to]) {
          edges.push({
            id: `rep:${e.from}:${e.to}`,
            source: `c:${e.from}`,
            target: `c:${e.to}`,
            relation: i18n.getMessage('replaced by'),
            lineStyle: EDGE_LINE.replaced,
            status: 'warning',
            kind: 'replaced'
          });
        }
      }
    }

    const nodes = [];
    for (const c of d.crafts) {
      if (craftVisible[c.key]) {
        nodes.push(this._craftNode(c));
      }
    }
    if (nt.person) {
      for (const p of d.people) {
        if (personUsed[p.id]) {
          nodes.push({
            id: `p:${p.id}`,
            label: p.name,
            sublabel: i18n.getMessage('Person'),
            icon: NODE_ICON.person,
            status: 'info',
            tooltip: p.name,
            kind: 'person'
          });
        }
      }
    }
    if (this._showStores) {
      const used = {};
      for (const c of d.crafts) {
        if (craftVisible[c.key]) {
          used[c.store] = true;
        }
      }
      for (const s of d.stores) {
        if (!used[s.path]) {
          continue;
        }
        nodes.push({
          id: `s:${s.path}`,
          label: s.name || s.path,
          sublabel: i18n.getMessage('Store'),
          icon: NODE_ICON.store,
          shape: 'ellipse',
          tooltip: s.path,
          kind: 'store'
        });
      }
      for (const c of d.crafts) {
        if (craftVisible[c.key]) {
          edges.push({
            id: `st:${c.store}:${c.key}`,
            source: `s:${c.store}`,
            target: `c:${c.key}`,
            relation: i18n.getMessage('contains'),
            lineStyle: EDGE_LINE.contains,
            kind: 'contains',
            showArrow: false
          });
        }
      }
    }
    // New arrays so the map re-renders.
    this._nodes = nodes;
    this._edges = edges;
    if (this._selectedId && !nodes.some(n => n.id === this._selectedId)) {
      this._selectedId = '';
    }
  }

  _statusLabel(status) {
    if (status === 'revoked') {
      return i18n.getMessage('Revoked');
    }
    if (status === 'deprecated') {
      return i18n.getMessage('Deprecated');
    }
    return '';
  }

  _craftNode(c) {
    const kinds = c.kinds.join(', ');
    const statusText = this._statusLabel(c.status);
    const node = {
      id: `c:${c.key}`,
      label: c.name,
      sublabel: statusText ? `${statusText} · ${kinds}` : kinds,
      icon: NODE_ICON[c.type],
      tooltip: c.name,
      kind: c.type
    };
    if (c.status === 'revoked') {
      node.status = 'error';
      node.indicators = [{icon: 'error'}];
    } else if (c.status === 'deprecated') {
      node.status = 'warning';
      node.indicators = [{icon: 'warning'}];
    } else if (c.type === 'memory') {
      node.status = 'success';
    }
    return node;
  }

  // ---- formatting -----------------------------------------------------

  _locale() {
    return (document.documentElement.lang || 'en').replace('_', '-');
  }

  _formatDate(value) {
    if (!value) {
      return '';
    }
    let text = String(value);
    if (!/[zZ]|[+-]\d\d:?\d\d$/.test(text)) {
      text = text.replace(' ', 'T') + 'Z';
    }
    const date = new Date(text);
    if (Number.isNaN(date.getTime())) {
      return String(value);
    }
    try {
      return new Intl.DateTimeFormat(this._locale(), {
        dateStyle: 'medium',
        timeStyle: 'short'
      }).format(date);
    } catch (e) {
      return date.toISOString();
    }
  }

  _typeLabel(kind) {
    switch (kind) {
      case 'person':
        return i18n.getMessage('Person');
      case 'memory':
        return i18n.getMessage('Memory');
      case 'craft':
        return i18n.getMessage('Craft');
      default:
        return i18n.getMessage('Store');
    }
  }

  // ---- events ----------------------------------------------------------

  // The map has no double-click event: two clicks on the same node within
  // DOUBLE_CLICK_MS open it. Enter on a keyboard-selected node fires node-click too,
  // so pressing Enter twice also opens it; the selection bar has an Open button.
  _onNodeClick(e) {
    const id = e.detail.node.id;
    const now = Date.now();
    const last = this._lastClick;
    this._selectedId = id;
    if (last.id === id && now - last.t < DOUBLE_CLICK_MS) {
      this._lastClick = {id: '', t: 0};
      this._openModal(id);
      return;
    }
    this._lastClick = {id, t: now};
  }

  _onCanvasTap() {
    this._selectedId = '';
    this._filtersOpen = false;
    this._legendOpen = false;
  }

  _toggleStores(e) {
    this._showStores = e.target.checked;
    this._recompute();
  }

  _changeStore(e) {
    this._storeFilter = e.target.value;
    this._recompute();
  }

  _changedFilterCount() {
    return (
      NODE_TYPES.filter(t => !this._nodeTypes[t]).length +
      EDGE_TYPES.filter(t => !this._edgeTypes[t]).length +
      (this._storeFilter !== '' ? 1 : 0) +
      (this._showStores ? 1 : 0)
    );
  }

  _resetFilters() {
    this._nodeTypes = {person: true, memory: true, craft: true};
    this._edgeTypes = {published: true, used: true, derived: true, replaced: true};
    this._storeFilter = '';
    this._showStores = false;
    this._recompute();
  }

  _select(id) {
    this._selectedId = id;
    this._focusId = id;
  }

  _clearSelection() {
    this._selectedId = '';
    this.renderRoot.querySelector('aiux-node-map')?.clearSelection();
  }

  connectedCallback() {
    super.connectedCallback();
    this.addEventListener('keydown', this._onHostKeydown);
  }

  disconnectedCallback() {
    this.removeEventListener('keydown', this._onHostKeydown);
    super.disconnectedCallback();
  }

  // Escape closes an open overlay panel and returns focus to its toggle button.
  // The modal stops Escape at its dialog, so this never closes a panel behind it.
  _onHostKeydown = e => {
    if (e.key !== 'Escape' || (!this._filtersOpen && !this._legendOpen)) {
      return;
    }
    const which = this._filtersOpen ? 'filters' : 'legend';
    this._filtersOpen = false;
    this._legendOpen = false;
    this.updateComplete.then(() =>
      this.renderRoot.querySelector(`#map-${which}-toggle`)?.focus()
    );
  };

  // ---- modal -----------------------------------------------------------

  _openModal(id) {
    this._modalId = id;
    this._modalTab = 'content';
    this._inspect = null;
    if (id.startsWith('c:')) {
      this._loadInspect(id.substring(2), null);
    }
  }

  _onModalClose(e) {
    if (e.target !== e.currentTarget) {
      return;
    }
    this._modalId = '';
    this._inspect = null;
  }

  async _loadInspect(key, digest) {
    const c = this._index.crafts[key];
    if (!c) {
      return;
    }
    const hash = key.indexOf('#');
    const body = {store_path: key.substring(0, hash), craft_id: key.substring(hash + 1)};
    if (digest) {
      body.digest = digest;
    }
    this._inspect = {loading: true, error: false, data: this._inspect?.data || null, key};
    try {
      const resp = await aiuxFetch(INSPECT_URL, {
        method: 'POST',
        headers: {Accept: 'application/json', 'Content-Type': 'application/json'},
        body: JSON.stringify(body)
      });
      if (!resp.ok) {
        throw new Error('HTTP ' + resp.status);
      }
      const json = await resp.json();
      const data = json.result || json;
      if (this._modalId !== 'c:' + key) {
        return;
      }
      this._inspect = {loading: false, error: false, data, key};
    } catch (e) {
      if (this._modalId === 'c:' + key) {
        this._inspect = {loading: false, error: true, data: null, key};
      }
    }
  }

  _userName(by) {
    if (typeof by !== 'string' || !by) {
      return '';
    }
    const un = by.substring(by.lastIndexOf('/') + 1);
    return this._index.people[un]?.name || un;
  }

  _shortDigest(digest) {
    return typeof digest === 'string' ? digest.replace('sha256:', '').substring(0, 8) : '';
  }

  _toTime(value) {
    if (!value) {
      return 0;
    }
    let text = String(value);
    if (!/[zZ]|[+-]\d\d:?\d\d$/.test(text)) {
      text = text.replace(' ', 'T') + 'Z';
    }
    const t = new Date(text).getTime();
    return Number.isNaN(t) ? 0 : t;
  }

  // Lifecycle events of a craft, oldest first: index versions compared pairwise, plus
  // the first use of each revision by each person.
  _lifecycle(data) {
    const events = [];
    let prev = null;
    for (const h of data.history || []) {
      const cur = h.index || {};
      const at = cur.updated_at || h.updated_at || h.committed_on;
      const actor = this._userName(h.committed_by);
      const curRevs = cur.revisions || {};
      const prevRevs = (prev && prev.revisions) || {};
      const before = events.length;
      if (cur.deleted) {
        events.push({at, kind: 'error', title: i18n.getMessage('Deleted'), actor});
      } else if (!prev) {
        const d = cur.default_revision_digest;
        events.push({
          at: curRevs[d]?.published_at || at,
          kind: 'info',
          title: i18n.getMessage('Published'),
          actor: this._userName(curRevs[d]?.by) || actor,
          digest: d
        });
      } else {
        for (const d of Object.keys(curRevs)) {
          if (!prevRevs[d]) {
            events.push({
              at: curRevs[d].published_at || at,
              kind: 'info',
              title: i18n.getMessage('New revision'),
              actor: this._userName(curRevs[d].by) || actor,
              digest: d
            });
          } else if (!!curRevs[d].revoked !== !!prevRevs[d].revoked) {
            events.push({
              at,
              kind: curRevs[d].revoked ? 'error' : 'success',
              title: curRevs[d].revoked
                ? i18n.getMessage('Revision revoked')
                : i18n.getMessage('Revision revocation cleared'),
              actor,
              digest: d,
              detail: curRevs[d].revoked?.reason || ''
            });
          }
        }
        for (const d of Object.keys(prevRevs)) {
          if (!curRevs[d]) {
            events.push({at, kind: 'warning', title: i18n.getMessage('Revision deleted'), actor, digest: d});
          }
        }
        if (
          cur.default_revision_digest !== prev.default_revision_digest &&
          prevRevs[cur.default_revision_digest]
        ) {
          events.push({
            at,
            kind: 'info',
            title: i18n.getMessage('Default revision changed'),
            actor,
            digest: cur.default_revision_digest
          });
        }
      }
      for (const [field, kind, onTitle, offTitle] of [
        ['deprecated', 'warning', i18n.getMessage('Deprecated'), i18n.getMessage('Deprecation cleared')],
        ['revoked', 'error', i18n.getMessage('Revoked'), i18n.getMessage('Revocation cleared')]
      ]) {
        const now = cur[field];
        const was = prev && prev[field];
        if (now && !was) {
          const replaced = Array.isArray(now.replaced_by) ? now.replaced_by : [];
          events.push({
            at: now.at || at,
            kind,
            title: onTitle,
            actor: this._userName(now.by) || actor,
            detail: now.reason || '',
            replacedBy: replaced
          });
        } else if (was && !now && prev) {
          events.push({at, kind: 'success', title: offTitle, actor});
        }
      }
      if (prev && events.length === before) {
        events.push({at, kind: 'neutral', title: i18n.getMessage('Index updated'), actor});
      }
      prev = cur;
    }
    for (const u of data.usage || []) {
      events.push({
        at: u.first_used,
        kind: 'neutral',
        title: i18n.getMessage('First used by {0}', [u.name || u.user]),
        detail: i18n.getMessage('{0} uses, last on {1}', [
          String(u.use_count),
          this._formatDate(u.last_used)
        ]),
        digest: u.digest
      });
    }
    return events.sort((a, b) => this._toTime(a.at) - this._toTime(b.at));
  }

  // CRAFT.md split into its YAML front matter and its body.
  _splitCraftMd(text) {
    const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text || '');
    return m ? {frontmatter: m[1], body: m[2]} : {frontmatter: '', body: text || ''};
  }

  // ---- rendering -------------------------------------------------------

  _edgeSwatch(kind) {
    const dotted = EDGE_LINE[kind] === 'dotted';
    return html`<svg
      class="${EDGE_COLOR[kind]} shrink-0"
      width="24"
      height="8"
      viewBox="0 0 24 8"
      aria-hidden="true"
    >
      <line
        x1="2"
        y1="4"
        x2="22"
        y2="4"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-dasharray=${dotted ? '1 4' : 'none'}
      ></line>
    </svg>`;
  }

  _pill(pressed, label, onClick, start) {
    return html`
      <button
        type="button"
        class="aiux-pill aiux-pill-sm ${pressed ? 'aiux-pill-primary' : ''}"
        aria-pressed=${pressed ? 'true' : 'false'}
        @click=${onClick}
      >
        ${start}${label}
      </button>
    `;
  }

  // Top-start overlay: search, the filter toggle with its panel, and reload.
  _renderFilterOverlay() {
    const changed = this._changedFilterCount();
    return html`
      <div class="flex flex-col items-start gap-2">
        <div class="flex items-center gap-2">
          ${extensions.search()}
          <button
            id="map-filters-toggle"
            type="button"
            class="aiux-btn aiux-btn-sm pointer-events-auto bg-base-100 shadow-sm"
            aria-expanded=${this._filtersOpen ? 'true' : 'false'}
            aria-controls="map-filters-panel"
            @click=${() => {
              this._filtersOpen = !this._filtersOpen;
              this._legendOpen = false;
            }}
          >
            ${icon({name: 'filter', size: 'sm'})} ${i18n.getMessage('Filters')}
            ${changed
              ? html`<span class="aiux-badge aiux-badge-sm aiux-badge-primary">
                  ${String(changed)}
                </span>`
              : nothing}
          </button>
          <button
            type="button"
            class="aiux-btn aiux-btn-sm aiux-btn-square pointer-events-auto bg-base-100 shadow-sm"
            aria-label=${i18n.getMessage('Reload')}
            title=${i18n.getMessage('Reload')}
            @click=${() => this._load()}
          >
            ${icon({name: 'arrow-clockwise', size: 'sm'})}
          </button>
        </div>
        ${this._filtersOpen ? this._renderFilterPanel() : nothing}
      </div>
    `;
  }

  _renderFilterPanel() {
    const d = this._data;
    const nodeLabels = {
      person: i18n.getMessage('People'),
      memory: i18n.getMessage('Memories'),
      craft: i18n.getMessage('Crafts')
    };
    const edgeLabels = {
      published: i18n.getMessage('Published'),
      used: i18n.getMessage('Used'),
      derived: i18n.getMessage('Derived from'),
      replaced: i18n.getMessage('Replaced by')
    };
    const nodeOn = NODE_TYPES.filter(t => this._nodeTypes[t]).length;
    const edgeOn = EDGE_TYPES.filter(t => this._edgeTypes[t]).length;
    const crafts = this._nodes.filter(n => n.kind === 'craft' || n.kind === 'memory').length;
    const people = this._nodes.filter(n => n.kind === 'person').length;
    return html`
      <form
        id="map-filters-panel"
        class="pointer-events-auto flex w-[26rem] max-w-[calc(100vw-4rem)] flex-col gap-4 rounded-box bg-base-100 p-4 shadow-lg"
        aria-label=${i18n.getMessage('Map filters')}
        @submit=${e => e.preventDefault()}
      >
        <div
          role="group"
          class="flex flex-col gap-2"
          aria-label=${i18n.getMessage('Show, {0} applied', [String(nodeOn)])}
        >
          <span class="text-sm font-semibold" aria-hidden="true">${i18n.getMessage('Show')}</span>
          <div class="flex flex-wrap gap-2">
            ${NODE_TYPES.map(t =>
              this._pill(
                this._nodeTypes[t],
                nodeLabels[t],
                () => {
                  this._nodeTypes = {...this._nodeTypes, [t]: !this._nodeTypes[t]};
                  this._recompute();
                },
                icon({name: NODE_ICON[t], size: 'sm'})
              )
            )}
          </div>
        </div>
        <div
          role="group"
          class="flex flex-col gap-2"
          aria-label=${i18n.getMessage('Relations, {0} applied', [String(edgeOn)])}
        >
          <span class="text-sm font-semibold" aria-hidden="true">
            ${i18n.getMessage('Relations')}
          </span>
          <div class="flex flex-wrap gap-2">
            ${EDGE_TYPES.map(t =>
              this._pill(
                this._edgeTypes[t],
                edgeLabels[t],
                () => {
                  this._edgeTypes = {...this._edgeTypes, [t]: !this._edgeTypes[t]};
                  this._recompute();
                },
                this._edgeSwatch(t)
              )
            )}
          </div>
        </div>
        <label class="flex flex-col gap-1 text-sm font-semibold">
          ${i18n.getMessage('Store')}
          <select
            class="aiux-select aiux-select-sm w-full font-normal"
            .value=${this._storeFilter}
            @change=${this._changeStore}
          >
            <option value="" ?selected=${this._storeFilter === ''}>
              ${i18n.getMessage('All stores')}
            </option>
            ${d.stores.map(
              s => html`
                <option value=${s.path} ?selected=${this._storeFilter === s.path}>
                  ${s.name || s.path}
                </option>
              `
            )}
          </select>
        </label>
        <label class="flex cursor-pointer items-center gap-2 text-sm">
          <input
            type="checkbox"
            class="aiux-toggle aiux-toggle-sm"
            .checked=${this._showStores}
            @change=${this._toggleStores}
          />
          ${i18n.getMessage('Show store nodes')}
        </label>
        <div class="flex items-center justify-between gap-2 border-t border-base-300 pt-3">
          <span class="text-sm text-text-secondary" role="status">
            ${i18n.getMessage('{0} crafts, {1} people', [String(crafts), String(people)])}
          </span>
          <button
            type="button"
            class="aiux-btn aiux-btn-ghost aiux-btn-sm"
            aria-label=${i18n.getMessage('Clear all filters')}
            ?disabled=${this._changedFilterCount() === 0}
            @click=${this._resetFilters}
          >
            ${i18n.getMessage('Reset filters')}
          </button>
        </div>
      </form>
    `;
  }

  // Bottom-start overlay: the legend toggle, with the legend panel above it.
  _renderLegendOverlay() {
    return html`
      <div class="flex flex-col items-start gap-2">
        ${this._legendOpen ? this._renderLegend() : nothing}
        <button
          id="map-legend-toggle"
          type="button"
          class="aiux-btn aiux-btn-sm pointer-events-auto bg-base-100 shadow-sm"
          aria-expanded=${this._legendOpen ? 'true' : 'false'}
          aria-controls="map-legend-panel"
          @click=${() => {
            this._legendOpen = !this._legendOpen;
            this._filtersOpen = false;
          }}
        >
          ${icon({name: 'circle-info', size: 'sm'})} ${i18n.getMessage('Legend')}
        </button>
      </div>
    `;
  }

  _renderLegend() {
    const nodeItems = [
      ['person', i18n.getMessage('Person')],
      ['memory', i18n.getMessage('Memory (insight, note, failure)')],
      ['craft', i18n.getMessage('Craft (procedure, intention, extension)')],
      ['store', i18n.getMessage('Store')]
    ];
    const statusItems = [
      ['warning', 'text-warning', i18n.getMessage('Deprecated')],
      ['error', 'text-error', i18n.getMessage('Revoked')]
    ];
    const edgeItems = [
      ['published', i18n.getMessage('Published')],
      ['used', i18n.getMessage('Used, thicker with more uses')],
      ['derived', i18n.getMessage('Derived from')],
      ['replaced', i18n.getMessage('Replaced by')]
    ];
    return html`
      <section
        id="map-legend-panel"
        aria-label=${i18n.getMessage('Legend')}
        class="pointer-events-auto flex w-72 flex-col gap-3 rounded-box bg-base-100 p-4 text-sm shadow-lg"
      >
        <ul class="flex flex-col gap-2">
          ${nodeItems.map(
            ([kind, text]) => html`
              <li class="flex items-center gap-2">
                <span class="${NODE_COLOR[kind]} flex w-6 justify-center">
                  ${icon({name: NODE_ICON[kind], size: 'sm'})}
                </span>
                ${text}
              </li>
            `
          )}
          ${statusItems.map(
            ([name, cls, text]) => html`
              <li class="flex items-center gap-2">
                <span class="${cls} flex w-6 justify-center">
                  ${icon({name: STATUS_ICON[name], size: 'sm'})}
                </span>
                ${text}
              </li>
            `
          )}
        </ul>
        <ul class="flex flex-col gap-2 border-t border-base-300 pt-3">
          ${edgeItems.map(
            ([kind, text]) => html`<li class="flex items-center gap-2">${this._edgeSwatch(kind)} ${text}</li>`
          )}
        </ul>
        <p class="border-t border-base-300 pt-3 text-text-secondary">
          ${i18n.getMessage('Double-click a node to open its content and lifecycle.')}
        </p>
      </section>
    `;
  }

  // Bottom-center overlay: the selected node, with Open and Clear.
  _renderSelectionBar() {
    const node = this._selectedId ? this._nodes.find(n => n.id === this._selectedId) : null;
    if (!node) {
      return html`<p
        class="rounded-full bg-base-100 px-3 py-1 text-xs text-text-secondary shadow-sm"
      >
        ${i18n.getMessage('Click a node to select it, double-click to open it.')}
      </p>`;
    }
    return html`
      <div
        class="pointer-events-auto flex max-w-[calc(100vw-4rem)] items-center gap-3 rounded-box bg-base-100 py-2 pe-2 ps-4 shadow-lg"
        role="group"
        aria-label=${i18n.getMessage('Selected node')}
      >
        <span class="${NODE_COLOR[node.kind] || ''}">${icon({name: node.icon, size: 'sm'})}</span>
        <span class="flex min-w-0 flex-col">
          <span class="truncate text-sm font-semibold">${node.label}</span>
          <span class="truncate text-xs text-text-secondary">
            ${this._typeLabel(node.kind)}${node.sublabel && node.kind !== 'person' && node.kind !== 'store'
              ? ' · ' + node.sublabel
              : nothing}
          </span>
        </span>
        <button
          type="button"
          class="aiux-btn aiux-btn-primary aiux-btn-sm"
          aria-haspopup="dialog"
          @click=${() => this._openModal(node.id)}
        >
          ${i18n.getMessage('Open')}
        </button>
        <button
          type="button"
          class="aiux-btn aiux-btn-ghost aiux-btn-circle aiux-btn-sm"
          aria-label=${i18n.getMessage('Clear selection')}
          title=${i18n.getMessage('Clear selection')}
          @click=${this._clearSelection}
        >
          ${icon({name: 'close', size: 'sm'})}
        </button>
      </div>
    `;
  }

  // ---- modal rendering ---------------------------------------------------

  _renderModal() {
    const id = this._modalId;
    if (!id) {
      return nothing;
    }
    const idx = this._index;
    let title = '';
    let body = nothing;
    if (id.startsWith('c:')) {
      const c = idx.crafts[id.substring(2)];
      title = c ? c.name : id;
      body = c ? this._renderCraftModal(c) : nothing;
    } else if (id.startsWith('p:')) {
      const p = idx.people[id.substring(2)];
      title = p ? p.name : id.substring(2);
      body = this._renderPersonModal(id.substring(2));
    } else {
      const s = idx.stores[id.substring(2)];
      title = s ? s.name || s.path : id.substring(2);
      body = s ? this._renderStoreModal(s) : nothing;
    }
    return html`
      <aiux-modal
        open
        size="xl"
        fill-height
        close-on-backdrop
        hide-actions
        label=${title}
        @aiux-modal:close=${this._onModalClose}
      >
        <h5 slot="header" class="break-words">${title}</h5>
        ${body}
      </aiux-modal>
    `;
  }

  _renderTabs(tabs) {
    return html`
      <aiux-tab-group
        class="mb-4 block"
        variant="bordered"
        tablist-label=${i18n.getMessage('Node sections')}
        .activeTab=${this._modalTab}
        .tabs=${tabs}
        @aiux-tab-group:tab-change=${e => (this._modalTab = e.detail.id)}
      ></aiux-tab-group>
    `;
  }

  _renderCraftModal(c) {
    const ins = this._inspect;
    const tabs = [
      {id: 'content', label: i18n.getMessage('Content')},
      {id: 'lifecycle', label: i18n.getMessage('Lifecycle')},
      {id: 'relations', label: i18n.getMessage('Relations')}
    ];
    let panel;
    if (this._modalTab === 'relations') {
      panel = this._renderCraftDetails(c, this._data);
    } else if (!ins || (ins.loading && !ins.data)) {
      panel = html`<div class="flex flex-col gap-3" role="status">
        <span class="sr-only">${i18n.getMessage('Loading...')}</span>
        <div class="aiux-skeleton h-8 w-1/2" aria-hidden="true"></div>
        <div class="aiux-skeleton h-64 w-full" aria-hidden="true"></div>
      </div>`;
    } else if (ins.error) {
      panel = html`<div role="alert" class="aiux-alert aiux-alert-error aiux-alert-soft">
        <span>${i18n.getMessage('The craft could not be loaded.')}</span>
        <button type="button" class="aiux-btn aiux-btn-sm" @click=${() => this._loadInspect(c.key, null)}>
          ${i18n.getMessage('Retry')}
        </button>
      </div>`;
    } else if (this._modalTab === 'lifecycle') {
      panel = this._renderLifecycle(ins.data);
    } else {
      panel = this._renderContent(c, ins);
    }
    const statusText = this._statusLabel(c.status);
    return html`
      <div class="mb-3 flex flex-wrap items-center gap-2 text-sm">
        <span class="${NODE_COLOR[c.type]}">${icon({name: NODE_ICON[c.type], size: 'sm'})}</span>
        <span>${this._typeLabel(c.type)}</span>
        ${c.kinds.map(k => html`<span class="aiux-badge aiux-badge-sm aiux-badge-ghost">${k}</span>`)}
        ${statusText
          ? html`<span
              class="aiux-badge aiux-badge-sm aiux-badge-soft ${c.status === 'revoked'
                ? 'aiux-badge-error'
                : 'aiux-badge-warning'}"
              >${statusText}</span
            >`
          : nothing}
        <span class="text-text-secondary">
          · ${this._index.stores[c.store]?.name || c.store}
        </span>
      </div>
      ${this._renderTabs(tabs)} ${panel}
    `;
  }

  _revisionOptions(data) {
    const index = (data.history || []).length
      ? data.history[data.history.length - 1].index || {}
      : {};
    const revs = index.revisions || {};
    return Object.keys(revs)
      .map(d => ({digest: d, ...revs[d], isDefault: d === index.default_revision_digest}))
      .sort((a, b) => this._toTime(b.published_at) - this._toTime(a.published_at));
  }

  _renderContent(c, ins) {
    const data = ins.data;
    const rev = data.revision;
    const options = this._revisionOptions(data);
    if (!rev) {
      return html`<p class="text-sm text-text-secondary">
        ${i18n.getMessage('This revision has no readable content.')}
      </p>`;
    }
    const parts = this._splitCraftMd(rev.craft_md);
    return html`
      <div class="flex flex-col gap-4">
        <label class="flex flex-wrap items-center gap-2 text-sm font-semibold">
          ${i18n.getMessage('Revision')}
          <select
            class="aiux-select aiux-select-sm w-auto max-w-full font-normal"
            .value=${rev.digest}
            ?disabled=${ins.loading}
            @change=${e => this._loadInspect(c.key, e.target.value)}
          >
            ${options.map(
              o => html`<option value=${o.digest} ?selected=${o.digest === rev.digest}>
                ${this._formatDate(o.published_at)} · ${this._userName(o.by)} ·
                ${this._shortDigest(o.digest)}${o.isDefault ? ' · ' + i18n.getMessage('current') : nothing}${o.revoked
                  ? ' · ' + i18n.getMessage('revoked')
                  : nothing}
              </option>`
            )}
          </select>
        </label>
        ${rev.revoked
          ? html`<div class="aiux-alert aiux-alert-error aiux-alert-soft" role="status">
              ${i18n.getMessage('This revision is revoked.')}
            </div>`
          : nothing}
        ${parts.frontmatter
          ? html`<details class="rounded-box border border-base-300">
              <summary class="cursor-pointer px-4 py-2 text-sm font-semibold">
                ${i18n.getMessage('Metadata')}
              </summary>
              <pre class="overflow-x-auto whitespace-pre-wrap break-words px-4 pb-3 text-xs">${parts.frontmatter}</pre>
            </details>`
          : nothing}
        ${ins.loading
          ? html`<div role="status">
              <span class="sr-only">${i18n.getMessage('Loading...')}</span>
              <div class="aiux-skeleton h-64 w-full" aria-hidden="true"></div>
            </div>`
          : html`<article
          class="whitespace-pre-wrap break-words rounded-box bg-base-200 p-4 font-mono text-sm leading-relaxed"
          aria-label=${i18n.getMessage('Content')}
        >${parts.body.trim()}</article>`}
        ${rev.assets.length
          ? html`<section aria-labelledby="craft-assets-title" class="text-sm">
              <h6 id="craft-assets-title" class="mb-1 font-semibold">
                ${i18n.getMessage('Supporting files')}
              </h6>
              <ul class="flex flex-col gap-1">
                ${rev.assets.map(
                  a => html`<li class="flex flex-wrap gap-2">
                    <span class="font-mono">${a.path}</span>
                    <span class="text-text-secondary">${this._formatBytes(a.size)}</span>
                  </li>`
                )}
              </ul>
            </section>`
          : nothing}
      </div>
    `;
  }

  _formatBytes(n) {
    try {
      return new Intl.NumberFormat(this._locale(), {
        style: 'unit',
        unit: n >= 1048576 ? 'megabyte' : n >= 1024 ? 'kilobyte' : 'byte',
        maximumFractionDigits: 1
      }).format(n >= 1048576 ? n / 1048576 : n >= 1024 ? n / 1024 : n);
    } catch (e) {
      return String(n);
    }
  }

  _renderLifecycle(data) {
    const events = this._lifecycle(data);
    const revisions = this._revisionOptions(data).length;
    const uses = (data.usage || []).reduce((s, u) => s + u.use_count, 0);
    const users = new Set((data.usage || []).map(u => u.user)).size;
    const lastUsed = (data.usage || []).reduce(
      (m, u) => (this._toTime(u.last_used) > this._toTime(m) ? u.last_used : m),
      ''
    );
    const first = (data.history || [])[0];
    const stats = [
      [i18n.getMessage('Created'), this._formatDate(first?.index?.revisions?.[first?.index?.default_revision_digest]?.published_at || first?.updated_at)],
      [i18n.getMessage('Revisions'), String(revisions)],
      [i18n.getMessage('Index versions'), String((data.history || []).length)],
      [i18n.getMessage('Uses'), String(uses)],
      [i18n.getMessage('People who used it'), String(users)],
      [i18n.getMessage('Last used'), lastUsed ? this._formatDate(lastUsed) : i18n.getMessage('Never')]
    ];
    const dot = {
      info: 'bg-info',
      success: 'bg-success',
      warning: 'bg-warning',
      error: 'bg-error',
      neutral: 'bg-base-300'
    };
    return html`
      <div class="flex flex-col gap-6">
        <dl class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          ${stats.map(
            ([k, v]) => html`<div class="rounded-box bg-base-200 p-3">
              <dt class="text-xs text-text-secondary">${k}</dt>
              <dd class="text-base font-semibold">${v}</dd>
            </div>`
          )}
        </dl>
        <ol class="flex flex-col" aria-label=${i18n.getMessage('Lifecycle')}>
          ${events.map(
            (ev, i) => html`
              <li class="flex gap-3">
                <span class="flex flex-col items-center" aria-hidden="true">
                  <span class="mt-1.5 size-3 shrink-0 rounded-full ${dot[ev.kind] || dot.neutral}"></span>
                  ${i < events.length - 1
                    ? html`<span class="w-px flex-1 bg-base-300"></span>`
                    : nothing}
                </span>
                <div class="flex min-w-0 flex-col gap-0.5 pb-5">
                  <span class="text-sm font-semibold">${ev.title}</span>
                  <span class="text-xs text-text-secondary">
                    ${this._formatDate(ev.at)}${ev.actor
                      ? ' · ' + i18n.getMessage('by {0}', [ev.actor])
                      : nothing}${ev.digest
                      ? ' · ' + i18n.getMessage('revision {0}', [this._shortDigest(ev.digest)])
                      : nothing}
                  </span>
                  ${ev.detail
                    ? html`<span class="break-words text-sm">${ev.detail}</span>`
                    : nothing}
                  ${ev.replacedBy && ev.replacedBy.length
                    ? html`<span class="break-all text-xs">
                        ${i18n.getMessage('Replaced by {0}', [ev.replacedBy.join(', ')])}
                      </span>`
                    : nothing}
                </div>
              </li>
            `
          )}
        </ol>
      </div>
    `;
  }

  _renderPersonModal(userName) {
    const d = this._data;
    const tabs = [
      {id: 'content', label: i18n.getMessage('Overview')},
      {id: 'lifecycle', label: i18n.getMessage('Activity')}
    ];
    let panel;
    if (this._modalTab === 'lifecycle') {
      const items = [];
      for (const e of d.published.filter(x => x.person === userName)) {
        const c = this._index.crafts[e.craft];
        if (c) {
          items.push({at: c.updated_at, title: i18n.getMessage('Published {0}', [c.name]), id: 'c:' + c.key});
        }
      }
      for (const e of d.used.filter(x => x.person === userName)) {
        const c = this._index.crafts[e.craft];
        items.push({
          at: e.last_used,
          title: i18n.getMessage('Used {0}', [c ? c.name : e.craft]),
          detail: i18n.getMessage('{0} uses', [String(e.count)]),
          id: 'c:' + e.craft
        });
      }
      items.sort((a, b) => this._toTime(b.at) - this._toTime(a.at));
      panel = items.length
        ? html`<ol class="flex flex-col gap-3" aria-label=${i18n.getMessage('Activity')}>
            ${items.map(
              it => html`<li class="flex flex-col">
                <button
                  type="button"
                  class="aiux-btn aiux-btn-link aiux-btn-sm h-auto min-h-0 justify-start px-0 text-left break-words"
                  @click=${() => this._openModal(it.id)}
                >
                  ${it.title}
                </button>
                <span class="text-xs text-text-secondary">
                  ${this._formatDate(it.at)}${it.detail ? ' · ' + it.detail : nothing}
                </span>
              </li>`
            )}
          </ol>`
        : html`<p class="text-sm text-text-secondary">${i18n.getMessage('No activity.')}</p>`;
    } else {
      panel = this._renderPersonDetails(userName, d);
    }
    return html`${this._renderTabs(tabs)} ${panel}`;
  }

  _renderStoreModal(s) {
    const crafts = this._data.crafts.filter(c => c.store === s.path);
    return html`
      <dl class="grid gap-2 text-sm">
        <dt class="font-semibold">${i18n.getMessage('Store')}</dt>
        <dd class="break-words">${s.path}</dd>
        <dt class="font-semibold">${i18n.getMessage('Access level')}</dt>
        <dd>${s.level}</dd>
        <dt class="font-semibold">${i18n.getMessage('Crafts')}</dt>
        <dd>
          <ul>
            ${crafts.map(c => html`<li>${this._linkButton('c:' + c.key, c.name, true)}</li>`)}
          </ul>
        </dd>
      </dl>
    `;
  }

  // Inside the modal a link opens that node there; on the map it selects and pans to it.
  _onLink(id) {
    if (this._modalId) {
      this._openModal(id);
    }
    this._select(id);
  }

  _linkButton(id, text) {
    return html`
      <button
        type="button"
        class="aiux-btn aiux-btn-link aiux-btn-xs h-auto min-h-0 px-0 text-left break-words"
        @click=${() => this._onLink(id)}
      >
        ${text}
      </button>
    `;
  }

  _renderCraftDetails(c, d) {
    const publishers = d.published
      .filter(e => e.craft === c.key)
      .map(e => this._index.people[e.person])
      .filter(Boolean);
    const users = d.used.filter(u => u.craft === c.key);
    const store = this._index.stores[c.store];
    const statusText = this._statusLabel(c.status);
    return html`
      <dl class="grid gap-2 text-sm">
        <dt class="font-semibold">${i18n.getMessage('Name')}</dt>
        <dd class="break-words">${c.name}</dd>
        <dt class="font-semibold">${i18n.getMessage('Type')}</dt>
        <dd>
          ${this._typeLabel(c.type)}
          ${statusText
            ? html`<span
                class="aiux-badge aiux-badge-sm aiux-badge-soft ${c.status ===
                'revoked'
                  ? 'aiux-badge-error'
                  : 'aiux-badge-warning'}"
                >${statusText}</span
              >`
            : nothing}
        </dd>
        <dt class="font-semibold">${i18n.getMessage('Kinds')}</dt>
        <dd class="flex flex-wrap gap-1">
          ${c.kinds.length
            ? c.kinds.map(
                k => html`<span class="aiux-badge aiux-badge-sm aiux-badge-ghost">${k}</span>`
              )
            : i18n.getMessage('None')}
        </dd>
        <dt class="font-semibold">${i18n.getMessage('Store')}</dt>
        <dd class="break-words">${store ? store.name || store.path : c.store}</dd>
        <dt class="font-semibold">${i18n.getMessage('Description')}</dt>
        <dd class="break-words">${c.description || i18n.getMessage('None')}</dd>
        <dt class="font-semibold">${i18n.getMessage('Published by')}</dt>
        <dd>
          ${publishers.length
            ? html`<ul>
                ${publishers.map(p => html`<li>${this._linkButton(`p:${p.id}`, p.name)}</li>`)}
              </ul>`
            : i18n.getMessage('None')}
        </dd>
        <dt class="font-semibold">${i18n.getMessage('Used by')}</dt>
        <dd>
          ${users.length
            ? html`<ul>
                ${users.map(
                  u => html`<li class="flex flex-wrap items-center gap-2">
                    ${this._linkButton(
                      `p:${u.person}`,
                      this._index.people[u.person]?.name || u.person
                    )}
                    <span class="text-text-secondary">
                      ${i18n.getMessage('{0} uses', [String(u.count)])}
                    </span>
                  </li>`
                )}
              </ul>`
            : i18n.getMessage('None')}
        </dd>
        <dt class="font-semibold">${i18n.getMessage('Last update')}</dt>
        <dd>${this._formatDate(c.updated_at)}</dd>
      </dl>
    `;
  }

  _renderPersonDetails(userName, d) {
    const p = this._index.people[userName];
    const pub = d.published.filter(e => e.person === userName);
    const use = d.used.filter(e => e.person === userName);
    const craftName = key => this._index.crafts[key]?.name || key;
    return html`
      <dl class="grid gap-2 text-sm">
        <dt class="font-semibold">${i18n.getMessage('Name')}</dt>
        <dd class="break-words">${p ? p.name : userName}</dd>
        <dt class="font-semibold">${i18n.getMessage('Published')}</dt>
        <dd>
          ${pub.length
            ? html`<ul>
                ${pub.map(
                  e => html`<li>${this._linkButton(`c:${e.craft}`, craftName(e.craft))}</li>`
                )}
              </ul>`
            : i18n.getMessage('None')}
        </dd>
        <dt class="font-semibold">${i18n.getMessage('Used')}</dt>
        <dd>
          ${use.length
            ? html`<ul>
                ${use.map(
                  e => html`<li class="flex flex-wrap items-center gap-2">
                    ${this._linkButton(`c:${e.craft}`, craftName(e.craft))}
                    <span class="text-text-secondary">
                      ${i18n.getMessage('{0} uses', [String(e.count)])}
                    </span>
                  </li>`
                )}
              </ul>`
            : i18n.getMessage('None')}
        </dd>
      </dl>
    `;
  }

  _renderBody() {
    if (this._loading) {
      return html`
        <div class="flex flex-col gap-3" role="status">
          <span class="sr-only">${i18n.getMessage('Loading map...')}</span>
          <div
            class="aiux-skeleton w-full"
            style=${styleMap({height: MAP_HEIGHT})}
            aria-hidden="true"
          ></div>
        </div>
      `;
    }
    if (this._error) {
      return html`
        <div role="alert" class="aiux-alert aiux-alert-error aiux-alert-soft">
          <span>${i18n.getMessage('The map could not be loaded.')}</span>
          <button type="button" class="aiux-btn aiux-btn-sm" @click=${() => this._load()}>
            ${i18n.getMessage('Retry')}
          </button>
        </div>
      `;
    }
    if (!this._data || this._data.crafts.length === 0) {
      return html`
        <div class="h-64">
          <aiux-empty-state-content
            icon="circle-question-outline"
            heading-text=${i18n.getMessage('No crafts to show')}
            body-text=${i18n.getMessage('No store you can read contains crafts yet.')}
          ></aiux-empty-state-content>
        </div>
      `;
    }
    const filteredEmpty = this._nodes.length === 0;
    return html`
      ${this._data.truncated
        ? html`<div class="aiux-alert aiux-alert-warning aiux-alert-soft" role="status">
            ${i18n.getMessage('Only the first crafts are shown.')}
          </div>`
        : nothing}
      <p class="sr-only" role="status">
        ${i18n.getMessage('{0} nodes, {1} edges', [
          String(this._nodes.length),
          String(this._edges.length)
        ])}
      </p>
      ${filteredEmpty
        ? html`<div
            class="flex flex-col items-center justify-center gap-4 rounded-box bg-base-100"
            style=${styleMap({height: MAP_HEIGHT})}
          >
            <aiux-empty-state-content
              icon="circle-question-outline"
              heading-text=${i18n.getMessage('Nothing matches the filters')}
              body-text=${i18n.getMessage('Change the filters to see more.')}
            ></aiux-empty-state-content>
            <button type="button" class="aiux-btn aiux-btn-sm" @click=${this._resetFilters}>
              ${i18n.getMessage('Reset filters')}
            </button>
          </div>`
        : html`
            <aiux-node-map
              layout="cose"
              height=${MAP_HEIGHT}
              popover-trigger="none"
              .nodes=${this._nodes}
              .edges=${this._edges}
              focus-element-id=${this._focusId}
              @aiux-node-map:node-click=${this._onNodeClick}
              @aiux-node-map:canvas-tap=${this._onCanvasTap}
            >
              <div slot="top-start">${this._renderFilterOverlay()}</div>
              <div slot="top-end">${extensions.toolbar()}</div>
              <div slot="bottom-start">${this._renderLegendOverlay()}</div>
              <div slot="bottom-center">${this._renderSelectionBar()}</div>
              <div slot="bottom-end">${extensions.minimap({visible: false})}</div>
            </aiux-node-map>
          `}
      ${this._renderModal()}
    `;
  }

  render() {
    return html`
      <div class="flex flex-col gap-3 px-4 pb-4">
        <h1 class="sr-only">${i18n.getMessage('CSP map')}</h1>
        ${this._renderBody()}
      </div>
    `;
  }
}
