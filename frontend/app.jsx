/**
 * Copyright (c) 2026 Tom O'Connor <tom@twinhelix.org>
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in
 * all copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

const { useState, useEffect, useMemo, useCallback, useRef } = React;

const CLASS_LABELS = {
  "1": "Class 1 — Motorbikes ≤ 200cc",
  "2": "Class 2 — Motorbikes > 200cc",
  "3": "Class 3 — 3-wheelers ≤ 450kg",
  "4": "Class 4 — Cars / vans ≤ 3000kg",
  "5": "Class 5 — Buses 13+ seats",
  "7": "Class 7 — Goods 3000–3500kg",
};

const PAGE_SIZE = 50;

function useDebounced(value, delay) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return v;
}

function buildQuery({ q, town, postcode, classes, matchAll, offset }) {
  const p = new URLSearchParams();
  if (q) p.set("q", q);
  if (town) p.set("town", town);
  if (postcode) p.set("postcode", postcode);
  for (const c of classes) p.append("class", c);
  if (matchAll) p.set("match", "all");
  p.set("limit", String(PAGE_SIZE));
  p.set("offset", String(offset));
  return p.toString();
}

function Sidebar({ filters, setFilters, meta }) {
  const set = (patch) => setFilters((f) => ({ ...f, ...patch, page: 0 }));
  const toggleClass = (c) => {
    const has = filters.classes.includes(c);
    set({ classes: has ? filters.classes.filter((x) => x !== c) : [...filters.classes, c] });
  };
  return (
    <aside className="sidebar">
      <div className="sidebar-head">
        <h1>MOT Finder</h1>
        <a
          className="gh-link"
          href="https://github.com/tomoconnor/mcmotfinder"
          target="_blank"
          rel="noopener noreferrer"
          title="View source on GitHub"
          aria-label="View source on GitHub"
        >
          <svg viewBox="0 0 16 16" width="20" height="20" aria-hidden="true">
            <path fill="currentColor" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8z"/>
          </svg>
        </a>
      </div>
      <div className="sub">
        {meta ? `${meta.total.toLocaleString()} active stations` : "loading…"}
      </div>

      <div className="field">
        <label>Search</label>
        <input
          placeholder="name, street, postcode…"
          value={filters.q}
          onChange={(e) => set({ q: e.target.value })}
        />
      </div>

      <div className="field">
        <label>Town</label>
        <input
          list="town-list"
          placeholder="any town"
          value={filters.town}
          onChange={(e) => set({ town: e.target.value })}
        />
        {meta && (
          <datalist id="town-list">
            {meta.towns.map((t) => <option key={t} value={t} />)}
          </datalist>
        )}
      </div>

      <div className="field">
        <label>Postcode prefix</label>
        <input
          placeholder="e.g. S17 or BS16"
          value={filters.postcode}
          onChange={(e) => set({ postcode: e.target.value.toUpperCase() })}
        />
      </div>

      <div className="field">
        <label>Test classes</label>
        <div className="classes">
          {(meta?.classes ?? ["1","2","3","4","5","7"]).map((c) => {
            const on = filters.classes.includes(c);
            return (
              <label key={c} className={"class-pill" + (on ? " on" : "")} title={CLASS_LABELS[c]}>
                <input type="checkbox" checked={on} onChange={() => toggleClass(c)} />
                Class {c}
              </label>
            );
          })}
        </div>
        {filters.classes.length > 1 && (
          <div className="match-toggle">
            <button className={!filters.matchAll ? "on" : ""} onClick={() => set({ matchAll: false })}>
              Any
            </button>
            <button className={filters.matchAll ? "on" : ""} onClick={() => set({ matchAll: true })}>
              All
            </button>
          </div>
        )}
      </div>

      <button
        className="reset"
        onClick={() => setFilters({ q: "", town: "", postcode: "", classes: [], matchAll: false, page: 0 })}
      >
        Reset filters
      </button>

      <div className="legend">
        <dl>
          {Object.entries(CLASS_LABELS).map(([k, v]) => (
            <React.Fragment key={k}>
              <dt>Class {k}</dt>
              <dd>{v.split("— ")[1]}</dd>
            </React.Fragment>
          ))}
        </dl>
      </div>
    </aside>
  );
}

function ClassesCell({ classes }) {
  return (
    <div className="classes-cell">
      {Object.entries(classes).map(([k, v]) => (
        <span key={k} className={"cls" + (v > 0 ? " has" : "")} title={`${CLASS_LABELS[k]} (${v} bays)`}>
          {k}
        </span>
      ))}
    </div>
  );
}

function Row({ s, expanded, onToggle }) {
  const addrLines = [s.address1, s.address2, s.address3].filter(Boolean);
  return (
    <>
      <tr className={expanded ? "expanded" : ""} onClick={onToggle}>
        <td>
          <strong>{s.trading_name}</strong>
          <div style={{ color: "var(--muted)", fontSize: 12 }}>{s.site_number}</div>
        </td>
        <td>{s.town}</td>
        <td>{s.postcode}</td>
        <td><ClassesCell classes={s.classes} /></td>
      </tr>
      {expanded && (
        <tr className="expanded">
          <td colSpan={4} className="detail">
            <dl className="grid">
              <dt>Address</dt><dd>{addrLines.join(", ") || "—"}</dd>
              <dt>Town</dt><dd>{s.town || "—"}</dd>
              <dt>Postcode</dt><dd>{s.postcode || "—"}</dd>
              <dt>Phone</dt><dd>{s.phone ? <a href={`tel:${s.phone.replace(/\s+/g,"")}`}>{s.phone}</a> : "—"}</dd>
              <dt>Site number</dt><dd>{s.site_number}</dd>
              <dt>Bays per class</dt>
              <dd>
                {Object.entries(s.classes).filter(([,v]) => v > 0).map(([k,v]) => `Class ${k}: ${v}`).join(" • ") || "—"}
              </dd>
            </dl>
          </td>
        </tr>
      )}
    </>
  );
}

function Results({ data, loading, error, page, setPage }) {
  const [expanded, setExpanded] = useState(null);
  useEffect(() => { setExpanded(null); }, [data]);

  if (error) return <div className="error">{error}</div>;
  if (loading && !data) return <div className="loading">Loading…</div>;
  if (!data) return null;

  const totalPages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));

  return (
    <>
      <div className="summary">
        <div className="count">
          {data.total.toLocaleString()}
          <small>match{data.total === 1 ? "" : "es"}</small>
        </div>
        <div className="page">
          {data.total > 0 && `showing ${data.offset + 1}–${data.offset + data.results.length} • page ${page + 1} of ${totalPages}`}
        </div>
      </div>

      {data.total === 0 ? (
        <div className="empty">No stations match these filters.</div>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Trading name</th>
              <th>Town</th>
              <th>Postcode</th>
              <th>Classes</th>
            </tr>
          </thead>
          <tbody>
            {data.results.map((s) => (
              <Row
                key={s.site_number}
                s={s}
                expanded={expanded === s.site_number}
                onToggle={() => setExpanded(expanded === s.site_number ? null : s.site_number)}
              />
            ))}
          </tbody>
        </table>
      )}

      {totalPages > 1 && (
        <div className="pager">
          <button disabled={page === 0} onClick={() => setPage(page - 1)}>← Prev</button>
          <button disabled={page >= totalPages - 1} onClick={() => setPage(page + 1)}>Next →</button>
        </div>
      )}
    </>
  );
}

function App() {
  const [filters, setFilters] = useState({
    q: "", town: "", postcode: "", classes: [], matchAll: false, page: 0,
  });
  const [meta, setMeta] = useState(null);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const debouncedQ = useDebounced(filters.q, 220);
  const debouncedTown = useDebounced(filters.town, 220);
  const debouncedPostcode = useDebounced(filters.postcode, 220);

  useEffect(() => {
    fetch("/api/meta")
      .then((r) => r.ok ? r.json() : Promise.reject(new Error("failed to load meta")))
      .then(setMeta)
      .catch((e) => setError(String(e)));
  }, []);

  const reqRef = useRef(0);
  useEffect(() => {
    const id = ++reqRef.current;
    const qs = buildQuery({
      q: debouncedQ,
      town: debouncedTown,
      postcode: debouncedPostcode,
      classes: filters.classes,
      matchAll: filters.matchAll,
      offset: filters.page * PAGE_SIZE,
    });
    setLoading(true);
    fetch("/api/centres?" + qs)
      .then((r) => r.ok ? r.json() : Promise.reject(new Error("query failed")))
      .then((j) => { if (id === reqRef.current) { setData(j); setError(null); } })
      .catch((e) => { if (id === reqRef.current) setError(String(e)); })
      .finally(() => { if (id === reqRef.current) setLoading(false); });
  }, [debouncedQ, debouncedTown, debouncedPostcode, filters.classes, filters.matchAll, filters.page]);

  const setPage = useCallback((p) => setFilters((f) => ({ ...f, page: p })), []);

  return (
    <div className="app">
      <Sidebar filters={filters} setFilters={setFilters} meta={meta} />
      <main className="main">
        <Results data={data} loading={loading} error={error} page={filters.page} setPage={setPage} />
      </main>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<App />);
