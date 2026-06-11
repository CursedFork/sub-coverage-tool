import { useEffect, useMemo, useRef, useState } from 'react';
import { parseTime, formatTime, formatRange, snapDown, snapUp } from './lib/time';
import {
  templateCsv,
  parseScheduleCsv,
  groupSchedule,
  coverageCsv,
  assignmentLabel,
  downloadFile,
} from './lib/schedule';
import { sampleSchedule } from './lib/sampleSchedule';
import './App.css';

const STORAGE_KEY = 'sub-coverage-state-v1';
const KINDS = ['Cover', 'Support', 'Duty', 'Break', 'Other'];
const BREAK_LENGTHS = [15, 20, 30, 45, 60];

let nextId = 1;
const uid = () => `id${Date.now().toString(36)}${nextId++}`;

function loadSaved() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    /* corrupted or unavailable storage — start fresh */
  }
  return null;
}

export default function App() {
  const saved = useRef(loadSaved()).current;
  const [schedule, setSchedule] = useState(saved?.schedule ?? []);
  const [scheduleErrors, setScheduleErrors] = useState([]);
  const [scheduleSource, setScheduleSource] = useState(saved?.scheduleSource ?? '');
  const [staff, setStaff] = useState(saved?.staff ?? []);
  const [chartTitle, setChartTitle] = useState(saved?.chartTitle ?? '');

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ schedule, scheduleSource, staff, chartTitle })
      );
    } catch {
      /* storage full or unavailable — skip persistence */
    }
  }, [schedule, scheduleSource, staff, chartTitle]);

  const grouped = useMemo(() => groupSchedule(schedule), [schedule]);

  return (
    <div className="page">
      <header className="hero no-print">
        <h1>Sub Coverage Builder</h1>
        <p>
          Build your school&rsquo;s sub coverage chart in minutes. Load your daily schedule,
          assign coverage from organized dropdowns, then print or export the chart.
          Everything stays in your browser &mdash; no account needed.
        </p>
      </header>

      <section className="card no-print">
        <h2>Steps to use this tool</h2>
        <ol className="how-to">
          <li>
            <strong>Load your school&rsquo;s schedule.</strong> Upload your schedule CSV in
            step 1 (or download the template and fill it in once &mdash; it can be reused
            every day).
          </li>
          <li>
            <strong>Add today&rsquo;s coverage staff.</strong> In step 2, add each sub, para,
            or specialist providing coverage by name.
          </li>
          <li>
            <strong>Build each person&rsquo;s day.</strong> Pick a type (cover, support,
            duty, or break), choose a block from the dropdown &mdash; times fill in
            automatically &mdash; and click <em>Add block</em>.
          </li>
          <li>
            <strong>Print or export.</strong> The chart in step 3 updates as you go. Print
            it or download it as a CSV when you&rsquo;re done.
          </li>
        </ol>
      </section>

      <ScheduleSection
        schedule={schedule}
        errors={scheduleErrors}
        source={scheduleSource}
        onLoad={(entries, source, errors) => {
          setScheduleErrors(errors);
          if (entries.length) {
            setSchedule(entries);
            setScheduleSource(source);
          }
        }}
        onClear={() => {
          setSchedule([]);
          setScheduleSource('');
          setScheduleErrors([]);
        }}
      />

      <StaffSection staff={staff} setStaff={setStaff} grouped={grouped} schedule={schedule} />

      <ChartSection
        staff={staff}
        schedule={schedule}
        chartTitle={chartTitle}
        setChartTitle={setChartTitle}
      />

      <footer className="footer no-print">
        Tip: your schedule and chart are saved in this browser automatically.
      </footer>
    </div>
  );
}

/* ---------- Step 1: school schedule ---------- */

function ScheduleSection({ schedule, errors, source, onLoad, onClear }) {
  const fileRef = useRef(null);

  const handleFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const { entries, errors: errs } = parseScheduleCsv(String(reader.result));
      onLoad(entries, file.name, errs);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const groupCount = new Set(schedule.map((s) => `${s.type}|${s.group}`)).size;

  return (
    <section className="card no-print">
      <h2><span className="step">1</span> School schedule</h2>
      <p className="muted">
        Upload a CSV of your school&rsquo;s typical day. It fills the dropdowns in step 2 with
        every grade, related-arts class, and lunch/recess duty &mdash; with the right times
        already attached. New here? Download the template to see the format, or load the
        sample schedule to explore.
      </p>
      <div className="btn-row">
        <button onClick={() => downloadFile('schedule-template.csv', templateCsv())}>
          Download CSV template
        </button>
        <button className="primary" onClick={() => fileRef.current?.click()}>
          Upload schedule CSV
        </button>
        <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={handleFile} />
        <button onClick={() => onLoad(sampleSchedule, 'Sample elementary schedule (K-5)', [])}>
          Load sample schedule
        </button>
        {schedule.length > 0 && (
          <button className="danger-ghost" onClick={onClear}>Clear schedule</button>
        )}
      </div>
      {schedule.length > 0 && (
        <p className="status ok">
          Loaded <strong>{source}</strong>: {schedule.length} blocks across {groupCount} groups.
        </p>
      )}
      {errors.length > 0 && (
        <div className="status err">
          <strong>Some rows were skipped:</strong>
          <ul>{errors.slice(0, 8).map((e, i) => <li key={i}>{e}</li>)}</ul>
          {errors.length > 8 && <p>&hellip;and {errors.length - 8} more.</p>}
        </div>
      )}
    </section>
  );
}

/* ---------- Step 2: staff & assignments ---------- */

function StaffSection({ staff, setStaff, grouped, schedule }) {
  const [newName, setNewName] = useState('');

  const addStaff = () => {
    const name = newName.trim();
    if (!name) return;
    setStaff([...staff, { id: uid(), name, assignments: [] }]);
    setNewName('');
  };

  const updateStaff = (id, fn) =>
    setStaff(staff.map((s) => (s.id === id ? fn(s) : s)));

  return (
    <section className="card no-print">
      <h2><span className="step">2</span> Coverage staff</h2>
      <p className="muted">
        Add each person providing coverage today (subs, paras, specialists), then build their
        day block by block.
      </p>
      <div className="btn-row">
        <input
          value={newName}
          placeholder="Name (e.g. Jane Doe)"
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && addStaff()}
        />
        <button className="primary" onClick={addStaff} disabled={!newName.trim()}>
          Add person
        </button>
      </div>

      {staff.length === 0 && <p className="empty">No one added yet.</p>}

      {staff.map((person) => (
        <StaffCard
          key={person.id}
          person={person}
          grouped={grouped}
          schedule={schedule}
          onChange={(fn) => updateStaff(person.id, fn)}
          onRemove={() => setStaff(staff.filter((s) => s.id !== person.id))}
        />
      ))}
    </section>
  );
}

function StaffCard({ person, grouped, schedule, onChange, onRemove }) {
  const sorted = [...person.assignments].sort((a, b) => a.start - b.start || a.end - b.end);
  const overlapping = new Set();
  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length; j++) {
      if (sorted[j].start < sorted[i].end) {
        overlapping.add(sorted[i].id);
        overlapping.add(sorted[j].id);
      }
    }
  }

  return (
    <div className="staff-card">
      <div className="staff-head">
        <h3>{person.name}</h3>
        <button className="danger-ghost" onClick={onRemove}>Remove</button>
      </div>

      {sorted.length > 0 && (
        <ul className="assignment-list">
          {sorted.map((a) => (
            <li key={a.id} className={overlapping.has(a.id) ? 'overlap' : ''}>
              <span className={`tag tag-${a.kind.toLowerCase()}`}>{a.kind}</span>
              <span className="a-label">
                {a.kind === 'Break'
                  ? a.note
                  : [a.target, a.note].filter(Boolean).join(' — ')}
              </span>
              <span className="a-time">{formatRange(a.start, a.end)}</span>
              {overlapping.has(a.id) && <span className="a-warn" title="Overlaps another block">⚠ overlap</span>}
              <button
                className="danger-ghost small"
                onClick={() =>
                  onChange((s) => ({ ...s, assignments: s.assignments.filter((x) => x.id !== a.id) }))
                }
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}

      <AssignmentForm
        grouped={grouped}
        schedule={schedule}
        onAdd={(a) => onChange((s) => ({ ...s, assignments: [...s.assignments, a] }))}
      />
    </div>
  );
}

function targetFor(entry) {
  if (entry.type === 'Duty') return entry.block;
  if (entry.type === 'Grade') return entry.group;
  return `${entry.group} (${entry.block})`;
}

function AssignmentForm({ grouped, schedule, onAdd }) {
  const [kind, setKind] = useState('Cover');
  const [blockIdx, setBlockIdx] = useState('');
  const [target, setTarget] = useState('');
  const [note, setNote] = useState('');
  const [startText, setStartText] = useState('');
  const [endText, setEndText] = useState('');
  const [breakLen, setBreakLen] = useState(30);
  const [error, setError] = useState('');

  const isBreak = kind === 'Break';

  // Which schedule categories each assignment type can pull from.
  const showsType = (kindValue, scheduleType) => {
    if (kindValue === 'Duty') return scheduleType === 'Duty';
    if (kindValue === 'Cover' || kindValue === 'Support') return scheduleType !== 'Duty';
    return true; // Other: no filter
  };
  const visibleGroups = grouped.filter(({ type }) => showsType(kind, type));

  const pickKind = (value) => {
    setKind(value);
    const entry = blockIdx === '' ? null : schedule[Number(blockIdx)];
    if (entry && !showsType(value, entry.type)) setBlockIdx('');
  };

  const pickBlock = (value) => {
    setBlockIdx(value);
    if (value === '') return;
    const entry = schedule[Number(value)];
    if (!entry) return;
    setTarget(targetFor(entry));
    setStartText(formatTime(entry.start));
    setEndText(formatTime(entry.end));
  };

  const setStart = (text) => {
    setStartText(text);
    if (isBreak) {
      const s = parseTime(text);
      if (s != null) setEndText(formatTime(s + breakLen));
    }
  };

  const pickBreakLen = (len) => {
    setBreakLen(len);
    const s = parseTime(startText);
    if (s != null) setEndText(formatTime(s + len));
  };

  const add = () => {
    const start = parseTime(startText);
    const end = parseTime(endText);
    if (!isBreak && !target.trim()) return setError('Pick a block or type where they’re going.');
    if (start == null) return setError('Start time should look like 9:10.');
    if (end == null) return setError('End time should look like 10:05.');
    if (end <= start) return setError('End time must be after start time.');
    setError('');
    onAdd({ id: uid(), kind, target: target.trim(), note: note.trim(), start, end });
    setBlockIdx('');
    setTarget('');
    setNote('');
    setStartText('');
    setEndText('');
  };

  return (
    <div className="assignment-form">
      <div className="form-row">
        <label>
          Type
          <select value={kind} onChange={(e) => pickKind(e.target.value)}>
            {KINDS.map((k) => <option key={k}>{k}</option>)}
          </select>
        </label>

        {!isBreak && (
          <label className="grow">
            Schedule block
            <select value={blockIdx} onChange={(e) => pickBlock(e.target.value)}>
              <option value="">
                {schedule.length ? 'Choose from schedule…' : 'No schedule loaded — see step 1'}
              </option>
              {visibleGroups.map(({ type, groups }) =>
                groups.map(({ group, entries }) => (
                  <optgroup key={`${type}|${group}`} label={`${type} — ${group}`}>
                    {entries.map((entry) => (
                      <option key={schedule.indexOf(entry)} value={schedule.indexOf(entry)}>
                        {entry.block} ({formatRange(entry.start, entry.end)})
                      </option>
                    ))}
                  </optgroup>
                ))
              )}
            </select>
          </label>
        )}

        {!isBreak && (
          <label className="grow">
            Where / who
            <input
              value={target}
              placeholder="e.g. Grade 1 – Smith"
              onChange={(e) => setTarget(e.target.value)}
            />
          </label>
        )}

        {isBreak && (
          <label>
            Length
            <select value={breakLen} onChange={(e) => pickBreakLen(Number(e.target.value))}>
              {BREAK_LENGTHS.map((l) => <option key={l} value={l}>{l} min</option>)}
            </select>
          </label>
        )}

        <label>
          Start
          <input
            value={startText}
            placeholder="9:10"
            className="time-input"
            onChange={(e) => setStart(e.target.value)}
          />
        </label>
        <label>
          End
          <input
            value={endText}
            placeholder="10:05"
            className="time-input"
            onChange={(e) => setEndText(e.target.value)}
          />
        </label>

        {!isBreak && (
          <label className="grow">
            Note <span className="optional">(optional)</span>
            <input
              value={note}
              placeholder="e.g. meet in Rm 114"
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
        )}

        <button className="primary" onClick={add}>Add block</button>
      </div>
      {error && <p className="status err inline">{error}</p>}
    </div>
  );
}

/* ---------- Step 3: the chart ---------- */

function ChartSection({ staff, schedule, chartTitle, setChartTitle }) {
  const allAssignments = staff.flatMap((s) => s.assignments);

  const times = [
    ...allAssignments.flatMap((a) => [a.start, a.end]),
    ...schedule.flatMap((e) => [e.start, e.end]),
  ];
  const gridStart = times.length ? snapDown(Math.min(...times)) : parseTime('8:30');
  const gridEnd = times.length ? snapUp(Math.max(...times)) : parseTime('16:00');
  const slots = Math.max(1, (gridEnd - gridStart) / 5);
  const slotOf = (mins) => Math.min(slots, Math.max(0, Math.round((mins - gridStart) / 5)));

  const today = new Date().toLocaleDateString(undefined, {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
  });

  return (
    <section className="card chart-card">
      <h2 className="no-print"><span className="step">3</span> Coverage chart</h2>

      <div className="btn-row no-print">
        <input
          className="grow"
          value={chartTitle}
          placeholder="Chart heading (e.g. Lincoln ES — Sub Coverage)"
          onChange={(e) => setChartTitle(e.target.value)}
        />
        <button onClick={() => window.print()} disabled={!staff.length}>Print</button>
        <button
          onClick={() => downloadFile('sub-coverage.csv', coverageCsv(staff, gridStart, gridEnd))}
          disabled={!staff.length}
        >
          Download CSV
        </button>
      </div>

      {staff.length === 0 ? (
        <p className="empty no-print">Add coverage staff in step 2 to see the chart.</p>
      ) : (
        <>
          <div className="chart-title-block">
            <h3>{chartTitle || 'Sub Coverage'}</h3>
            <p className="muted">{today}</p>
          </div>
          <div className="chart-scroll">
            <div
              className="chart"
              style={{
                gridTemplateColumns: `64px repeat(${staff.length}, minmax(150px, 1fr))`,
                gridTemplateRows: `auto repeat(${slots}, 15px)`,
              }}
            >
              <div className="chart-corner" style={{ gridRow: 1, gridColumn: 1 }}>Time</div>
              {staff.map((s, i) => (
                <div key={s.id} className="chart-head" style={{ gridRow: 1, gridColumn: i + 2 }}>
                  {s.name}
                </div>
              ))}

              {Array.from({ length: slots }, (_, i) => gridStart + i * 5)
                .filter((t) => t % 30 === 0)
                .map((t) => (
                  <div
                    key={t}
                    className="time-label"
                    style={{
                      gridColumn: 1,
                      gridRow: `${slotOf(t) + 2} / ${Math.min(slotOf(t) + 8, slots + 2)}`,
                    }}
                  >
                    {formatTime(t)}
                  </div>
                ))}

              {staff.map((s, i) => (
                <div
                  key={`bg-${s.id}`}
                  className="col-bg"
                  style={{ gridColumn: i + 2, gridRow: `2 / ${slots + 2}` }}
                />
              ))}

              {staff.flatMap((s, i) =>
                s.assignments.map((a) => {
                  const rowStart = slotOf(snapDown(a.start)) + 2;
                  const rowEnd = Math.max(rowStart + 1, slotOf(snapUp(a.end)) + 2);
                  const tall = rowEnd - rowStart >= 4;
                  return (
                    <div
                      key={a.id}
                      className={`blk blk-${a.kind.toLowerCase()}`}
                      style={{ gridColumn: i + 2, gridRow: `${rowStart} / ${rowEnd}` }}
                      title={`${assignmentLabel(a)} · ${formatRange(a.start, a.end)}`}
                    >
                      <span className="blk-label">{assignmentLabel(a)}</span>
                      {tall && <span className="blk-time">{formatRange(a.start, a.end)}</span>}
                    </div>
                  );
                })
              )}
            </div>
          </div>
          <div className="legend no-print">
            {KINDS.map((k) => (
              <span key={k} className="legend-item">
                <span className={`swatch blk-${k.toLowerCase()}`} /> {k}
              </span>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
