import Papa from 'papaparse';
import { parseTime, formatTime } from './time';

// A schedule entry: { type, group, block, start, end }
//   type:  "Grade" | "Related Arts" | "Duty" (free-form, used for grouping)
//   group: "Kindergarten", "Grade 1", "Art", "Lunch/Recess" ...
//   block: "ELA Whole Group", "Recess", ...
//   start/end: minutes since midnight

export const TEMPLATE_HEADERS = ['Type', 'Group', 'Block', 'Start', 'End'];

export const TEMPLATE_ROWS = [
  ['Grade', 'Kindergarten', 'Arrival & Homeroom', '9:10', '9:25'],
  ['Grade', 'Kindergarten', 'ELA Whole Group', '9:40', '10:15'],
  ['Grade', 'Kindergarten', 'Lunch', '11:10', '11:40'],
  ['Grade', 'Kindergarten', 'Recess', '11:40', '12:10'],
  ['Grade', 'Grade 1', 'Arrival & Homeroom', '9:10', '9:25'],
  ['Grade', 'Grade 1', 'ELA Small Groups', '9:35', '10:35'],
  ['Related Arts', 'Art', 'Class Period 1', '9:40', '10:40'],
  ['Related Arts', 'PE', 'Class Period 1', '9:40', '10:40'],
  ['Duty', 'Lunch/Recess Duty', 'Grade 2 Lunch', '10:40', '11:10'],
  ['Duty', 'Lunch/Recess Duty', 'Grade 2 Recess', '11:10', '11:40'],
];

export function templateCsv() {
  return Papa.unparse({ fields: TEMPLATE_HEADERS, data: TEMPLATE_ROWS });
}

// Parse an uploaded schedule CSV. Returns { entries, errors }.
export function parseScheduleCsv(text) {
  const result = Papa.parse(text.trim(), { header: true, skipEmptyLines: true });
  const errors = [];
  const entries = [];

  const fields = (result.meta.fields || []).map((f) => f.trim().toLowerCase());
  const required = TEMPLATE_HEADERS.map((h) => h.toLowerCase());
  const missing = required.filter((h) => !fields.includes(h));
  if (missing.length) {
    return {
      entries: [],
      errors: [`Missing column(s): ${missing.join(', ')}. Expected headers: ${TEMPLATE_HEADERS.join(', ')}.`],
    };
  }

  result.data.forEach((row, i) => {
    // Normalize keys so "Start " and "start" both work.
    const get = (name) => {
      const key = Object.keys(row).find((k) => k.trim().toLowerCase() === name);
      return key ? String(row[key]).trim() : '';
    };
    const type = get('type');
    const group = get('group');
    const block = get('block');
    const start = parseTime(get('start'));
    const end = parseTime(get('end'));
    const line = i + 2; // header is line 1

    if (!group && !block) return; // ignore blank-ish rows
    if (!group) { errors.push(`Line ${line}: missing Group.`); return; }
    if (!block) { errors.push(`Line ${line}: missing Block.`); return; }
    if (start == null) { errors.push(`Line ${line}: can't read Start time "${get('start')}" (use H:MM, e.g. 9:10).`); return; }
    if (end == null) { errors.push(`Line ${line}: can't read End time "${get('end')}" (use H:MM, e.g. 10:05).`); return; }
    if (end <= start) { errors.push(`Line ${line}: End (${get('end')}) must be after Start (${get('start')}).`); return; }

    entries.push({ type: type || 'Other', group, block, start, end });
  });

  return { entries, errors };
}

// Group entries for the assignment dropdown: [{ type, groups: [{ group, entries }] }]
export function groupSchedule(entries) {
  const byType = new Map();
  for (const e of entries) {
    if (!byType.has(e.type)) byType.set(e.type, new Map());
    const byGroup = byType.get(e.type);
    if (!byGroup.has(e.group)) byGroup.set(e.group, []);
    byGroup.get(e.group).push(e);
  }
  return [...byType.entries()].map(([type, byGroup]) => ({
    type,
    groups: [...byGroup.entries()].map(([group, list]) => ({
      group,
      entries: [...list].sort((a, b) => a.start - b.start),
    })),
  }));
}

// Export the finished coverage chart as a CSV grid:
// one row per 5-minute slot, one column per staff member.
export function coverageCsv(staff, gridStart, gridEnd) {
  const fields = ['Time', ...staff.map((s) => s.name || 'Unnamed')];
  const data = [];
  for (let t = gridStart; t < gridEnd; t += 5) {
    const row = [formatTime(t)];
    for (const s of staff) {
      const a = s.assignments.find((x) => Math.floor(x.start / 5) * 5 === t);
      row.push(a ? `${assignmentLabel(a)} (${formatTime(a.start)} - ${formatTime(a.end)})` : '');
    }
    data.push(row);
  }
  return Papa.unparse({ fields, data });
}

export function assignmentLabel(a) {
  if (a.kind === 'Break') return a.note ? `Break – ${a.note}` : 'Break';
  const base = a.kind === 'Other' ? '' : `${a.kind} `;
  const target = a.target || '';
  const note = a.note ? ` ${a.note}` : '';
  return `${base}${target}${note}`.trim() || 'Untitled';
}

export function downloadFile(filename, text, mime = 'text/csv') {
  const blob = new Blob([text], { type: `${mime};charset=utf-8;` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
