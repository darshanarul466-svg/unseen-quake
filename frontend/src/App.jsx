import { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Flag, Inbox, Map as MapIcon, Minus, PanelLeftClose, PanelLeftOpen, Plus } from 'lucide-react';
import MapCanvas from './MapCanvas.jsx';
import Seismic from './Seismic.jsx';
import { N, makeScene, probs } from './scene.js';
import { createStation } from './station.js';
import { FIELD_CHECK, GRADES, clock, fit, pct, saveText, useNarrow } from './lib.js';

const STEPS = ['Aligning images', 'Finding buildings', 'Grading damage', 'Checking confidence'];
const STATUS = { done: 'Done', processing: 'Processing', awaiting: 'Awaiting imagery' };
const TEMPERATURE = 1.7;
const ago = (h) => new Date(Date.now() - h * 36e5);

const Dot = ({ g }) => <i className="dot" style={{ background: GRADES[g].color }} />;

function Crop({ img, b }) {   // one building, cut from the before or after image
  const cv = useRef();
  useEffect(() => {
    const g = fit(cv.current, 160, 160), s = Math.max(b.x1 - b.x0, b.y1 - b.y0) * 1.5, k = img.width / N;
    g.fillStyle = '#777'; g.fillRect(0, 0, 160, 160);
    g.drawImage(img, (b.cx - s / 2) * k, (b.cy - s / 2) * k, s * k, s * k, 0, 0, 160, 160);
  }, [img, b]);
  return <canvas ref={cv} className="crop" />;
}
function Tile({ img }) {
  const cv = useRef();
  useEffect(() => { fit(cv.current, 640, 640).drawImage(img, 0, 0, 640, 640); }, [img]);
  return <canvas ref={cv} />;
}
function Pick({ label, onImage, onError }) {
  const file = useRef();
  const read = (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    const r = new FileReader(), fail = () => onError('That file is not an image');
    r.onerror = fail;
    r.onload = () => { const im = new Image(); im.onload = () => onImage(r.result); im.onerror = fail; im.src = r.result; };
    r.readAsDataURL(f);
  };
  return <><button className="btn" onClick={() => file.current.click()}>{label}</button><input ref={file} type="file" accept="image/*" hidden onChange={read} /></>;
}
const arrows = (e) => {   // up and down move through a list
  const d = { ArrowDown: 'nextElementSibling', ArrowUp: 'previousElementSibling' }[e.key], to = d && document.activeElement[d];
  if (to) { e.preventDefault(); to.focus(); }
};

export default function App() {
  const narrow = useNarrow(), scene = useMemo(makeScene, []), station = useMemo(createStation, []);
  const ranked = useMemo(() => {
    for (const b of scene.list) { const p = probs(b.logits, TEMPERATURE); b.conf = p[b.pred]; b.check = b.conf < FIELD_CHECK; b.risk = p[1] + 2 * p[2] + 3 * p[3]; }
    return [...scene.list].sort((a, b) => b.pred - a.pred || b.risk - a.risk);
  }, [scene]);
  const [view, setView] = useState('map'), [toast, setToast] = useState('');
  const [jobs, setJobs] = useState(() => [
    { id: 2, station: 'Station B', when: ago(5), status: 'awaiting', before: 'archive', after: null },
    { id: 1, station: 'Station A', when: ago(53), status: 'done', before: 'archive', after: 'sample' },
  ]);
  const [shownJob, setShownJob] = useState(1), [jobId, setJobId] = useState(2);
  const [mode, setMode] = useState('split'), [filter, setFilter] = useState('all'), [sel, setSel] = useState(null);
  const [events, setEvents] = useState([]), [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(true), side = open || narrow;
  const map = useRef(), nextId = useRef(3);

  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 2600); return () => clearTimeout(t); }, [toast]);
  useEffect(() => {   // move running jobs along
    if (!jobs.some((j) => j.status === 'processing')) return;
    const t = setTimeout(() => setJobs((all) => all.map((j) => j.status !== 'processing' ? j : j.step + 1 < STEPS.length ? { ...j, step: j.step + 1 } : { ...j, status: 'done' })), 900);
    return () => clearTimeout(t);
  }, [jobs]);
  station.onTrigger = ({ delay }) => {   // a trigger saves an event and opens a job that waits for images
    const id = nextId.current++, when = new Date();
    setJobs((all) => [{ id, station: 'Station A', when, status: 'awaiting', before: 'archive', after: null }, ...all]);
    setEvents((all) => [{ id, when, delay }, ...all]);
  };

  const fits = { all: () => true, check: (b) => b.check }, test = fits[filter] || ((b) => b.pred === filter);
  const list = ranked.filter(test), b = scene.byId[sel], at = list.indexOf(b);
  const job = jobs.find((j) => j.id === jobId), waiting = jobs.filter((j) => j.status === 'awaiting').length;
  const change = (patch) => setJobs((all) => all.map((j) => (j.id === jobId ? { ...j, ...patch } : j)));
  const openMap = (id) => { setShownJob(id); setSel(null); setFilter('all'); setView('map'); };
  const pickFilter = (f) => { setFilter(f); setSel(null); };
  const pickBuilding = (id) => setSel(id);
  const save = async () => setToast(await saveText(`event-${shownJob}.geojson`, JSON.stringify({
    type: 'FeatureCollection', note: 'Sample data. Coordinates are image pixels.',
    features: ranked.map((q) => ({ type: 'Feature', properties: { id: q.id, grade: GRADES[q.pred].name, confidence: +q.conf.toFixed(3), field_check: q.check },
      geometry: { type: 'Polygon', coordinates: [[...q.poly, q.poly[0]].map(([x, y]) => [+x.toFixed(1), +y.toFixed(1)])] } })),
  })));

  const nav = (
    <nav className="nav" aria-label="Views">
      {[['map', 'Map', MapIcon], ['jobs', 'Jobs', Inbox, waiting], ['seismic', 'Seismic', Activity]].map(([k, name, Icon, n]) => (
        <button key={k} aria-current={view === k ? 'page' : undefined} onClick={() => setView(k)}><Icon size={17} /><span>{name}</span>{n > 0 && <em aria-label={`${n} waiting`}>{n}</em>}</button>
      ))}
    </nav>
  );

  const mapPanel = b ? (
    <section className="panel">
      <div className="bar">
        <button className="plain" onClick={() => setSel(null)}><ChevronLeft size={17} />Buildings</button>
        <div className="pair">
          <button aria-label="Previous building" disabled={at <= 0} onClick={() => setSel(list[at - 1].id)}><ChevronUp size={16} /></button>
          <button aria-label="Next building" disabled={at < 0 || at >= list.length - 1} onClick={() => setSel(list[at + 1].id)}><ChevronDown size={16} /></button>
        </div>
      </div>
      <h2>Building {b.id}</h2>
      <div className="crops"><figure><Crop img={scene.pre} b={b} /><figcaption>Before</figcaption></figure><figure><Crop img={scene.post} b={b} /><figcaption>After</figcaption></figure></div>
      <dl className="facts">
        <div><dt>Damage</dt><dd><Dot g={b.pred} />{GRADES[b.pred].name}</dd></div>
        <div><dt>Confidence</dt><dd>{pct(b.conf)}</dd></div>
      </dl>
      {b.check && <p className="flag"><Flag size={15} /><span>Needs a field check. Confidence is below 60%.</span></p>}
    </section>
  ) : (
    <section className="panel fill">
      <div className="bar"><div><h2>Event {shownJob}</h2><p className="sub">{scene.list.length} buildings</p></div><button className="btn" onClick={save}>Export GeoJSON</button></div>
      <div className="tools">
        <div className="seg" role="group" aria-label="Image shown">{[['before', 'Before'], ['split', 'Swipe'], ['after', 'After']].map(([k, t]) => <button key={k} aria-pressed={mode === k} onClick={() => setMode(k)}>{t}</button>)}</div>
        <div className="pair"><button aria-label="Zoom out" onClick={() => map.current.zoomOut()}><Minus size={16} /></button><button aria-label="Zoom in" onClick={() => map.current.zoomIn()}><Plus size={16} /></button></div>
      </div>
      <h3>Damage</h3>
      <div className="rows" onKeyDown={arrows}>
        {[['all', 'All buildings'], [3, 'Destroyed'], [2, 'Major'], [1, 'Minor'], [0, 'No damage'], ['check', 'Needs field check']].map(([k, t]) => (
          <button key={k} className="row" aria-pressed={filter === k} onClick={() => pickFilter(k)}>
            {typeof k === 'number' ? <Dot g={k} /> : k === 'check' ? <Flag size={13} /> : <i className="dot ring" />}<span>{t}</span>
            <em>{ranked.filter(fits[k] || ((q) => q.pred === k)).length}</em>
          </button>
        ))}
      </div>
      <h3>Worst first</h3>
      <div className="rows list" onKeyDown={arrows}>
        {list.map((q) => (
          <button key={q.id} className="row" onClick={() => pickBuilding(q.id)}><Dot g={q.pred} /><span>Building {q.id}<small>{GRADES[q.pred].name}</small></span>{q.check && <Flag size={13} aria-label="Needs field check" />}<em>{pct(q.conf)}</em></button>
        ))}
      </div>
    </section>
  );

  const jobsPanel = (
    <section className="panel">
      <h3>Events</h3>
      <div className="rows" onKeyDown={arrows}>
        {jobs.map((j) => <button key={j.id} className="row tall" aria-pressed={j.id === jobId} onClick={() => setJobId(j.id)}><span>Event {j.id}<small>{STATUS[j.status]}</small></span><em>{clock(j.when)}</em></button>)}
      </div>
      <h3>Images for event {job.id}</h3>
      <div className="card">
        <div><span>Before<small>{job.before === 'archive' ? 'From archive' : 'Uploaded'}</small></span>{job.status === 'awaiting' && <Pick label="Replace" onImage={(u) => change({ before: u })} onError={setToast} />}</div>
        <div><span>After<small>{!job.after ? 'Not added' : job.after === 'sample' ? 'Sample image' : 'Uploaded'}</small></span>{job.status === 'awaiting' && <Pick label={job.after ? 'Replace' : 'Upload'} onImage={(u) => change({ after: u })} onError={setToast} />}</div>
      </div>
      {job.status === 'done' ? <button className="primary" onClick={() => openMap(job.id)}>Open Map</button>
        : <button className="primary" disabled={!job.after || job.status === 'processing'} onClick={() => change({ status: 'processing', step: 0 })}>{job.status === 'processing' ? 'Processing' : 'Assess Damage'}</button>}
      {job.status === 'awaiting' && !job.after && <button className="link" onClick={() => change({ after: 'sample' })}>Use a sample after image</button>}
    </section>
  );

  const seismicPanel = (
    <section className="panel">
      <h2>Station A</h2><p className="sub">Simulated signal</p>
      <button className={busy ? 'primary stop' : 'primary'} onClick={() => { if (busy) station.stop(); else station.shake(); setBusy(!busy); }}>{busy ? 'Stop Earthquake' : 'Simulate Earthquake'}</button>
      <h3>Saved events</h3>
      {events.length === 0 ? <p className="sub empty">None yet. A trigger saves one here and opens a job.</p> : (
        <div className="rows" onKeyDown={arrows}>
          {events.map((e) => <button key={e.id} className="row tall" onClick={() => { setJobId(e.id); setView('jobs'); }}><span>Event {e.id}<small>{e.delay == null ? 'No P-wave: false trigger' : `Triggered ${e.delay.toFixed(2)} s after the P-wave`}</small></span><ChevronRight size={15} /></button>)}
        </div>
      )}
    </section>
  );

  const picture = (src, tile, name) => (
    <figure><div className="well">{!src ? <p>Waiting for the after image</p> : src === 'archive' || src === 'sample' ? <Tile img={tile} /> : <img src={src} alt={`${name} image`} />}</div><figcaption>{name}</figcaption></figure>
  );

  return (
    <div className={`app v-${view}${side ? '' : ' closed'}`}>
      <main>
        {view === 'map' && <MapCanvas ref={map} {...{ scene, sel, mode }} shown={test} onSelect={pickBuilding} tagLeft={side ? 14 : 66} />}
        {view === 'jobs' && (
          <div className="page">
            <header><h1>Event {job.id}</h1><p>{job.station}, {clock(job.when)}</p></header>
            <div className="pictures">{picture(job.before, scene.pre, 'Before')}{picture(job.after, scene.post, 'After')}</div>
            <div className="state" role="status">
              {job.status === 'processing' ? <><p>{STEPS[job.step]}</p><div className="meter"><i style={{ width: `${((job.step + 1) / STEPS.length) * 100}%` }} /></div></>
                : <p>{job.status === 'done' ? 'Assessment done. The map shows sample results.' : job.after ? 'Both images are ready.' : 'Awaiting imagery.'}</p>}
            </div>
          </div>
        )}
        {view === 'seismic' && <div className="page"><header><h1>Ground motion</h1><p>Last 30 seconds, simulated</p></header><Seismic station={station} onBusy={setBusy} /></div>}
      </main>
      <aside id="sidebar" aria-label="Sidebar" inert={side ? undefined : ''}>
        <header><strong>Earthquake Damage</strong><span>Mockup with sample data</span></header>
        {nav}
        {view === 'map' ? mapPanel : view === 'jobs' ? jobsPanel : seismicPanel}
      </aside>
      <button className="toggle" aria-label={open ? 'Hide sidebar' : 'Show sidebar'} title={open ? 'Hide sidebar' : 'Show sidebar'} aria-expanded={open} aria-controls="sidebar" onClick={(e) => { if (e.detail < 2) setOpen(!open); }}>{open ? <PanelLeftClose size={20} /> : <PanelLeftOpen size={20} />}</button>
      <div className="toast" role="status" data-on={!!toast}>{toast}</div>
    </div>
  );
}
