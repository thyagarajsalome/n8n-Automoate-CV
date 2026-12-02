#!/usr/bin/env node
/**
 * Dual-CV Application Tracker CLI
 * Tracks job applications across:
 *   1) Full Stack Web Developer
 *   2) 3D Designer
 *   3) Hybrid
 *
 * Keeps `tracker/records.json` and `tracker/job-tracker.csv` in sync with the
 * n8n `Job Tracker` Google Sheet schema.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RECORDS_PATH = path.join(__dirname, 'records.json');
const CSV_PATH = path.join(__dirname, 'job-tracker.csv');

const CV_TRACKS = {
  fullstack: {
    label: 'Full Stack Web Developer',
    defaultLink: 'https://drive.google.com/file/d/15XMlUuCTagaaIa-JFNRrIw-gWXB4w1ZW/view',
  },
  'full stack web developer': {
    label: 'Full Stack Web Developer',
    defaultLink: 'https://drive.google.com/file/d/15XMlUuCTagaaIa-JFNRrIw-gWXB4w1ZW/view',
  },
  '3d': {
    label: '3D Designer',
    defaultLink: 'https://drive.google.com/file/d/1t2vAgacsYJni5oZO4HZ7Qc8hUp861Dg7/view',
  },
  '3d designer': {
    label: '3D Designer',
    defaultLink: 'https://drive.google.com/file/d/1t2vAgacsYJni5oZO4HZ7Qc8hUp861Dg7/view',
  },
  hybrid: {
    label: 'Hybrid',
    defaultLink: 'https://docs.google.com/document/d/1Lz7U4nqKElZ2dDQkIinodrThSBwgkyBxJ27rheHL5tc/edit',
  },
};

const CSV_HEADERS = [
  'Date',
  'CV Track',
  'Company',
  'Role',
  'Location',
  'Work Mode',
  'Match Score',
  'Job Link',
  'Tailored CV Link',
  'Status',
  'Notes',
];

function resolveTrack(input) {
  if (!input) return null;
  return CV_TRACKS[String(input).trim().toLowerCase()] || null;
}

function loadRecords() {
  if (!fs.existsSync(RECORDS_PATH)) {
    return { nextId: 1, records: [] };
  }
  const parsed = JSON.parse(fs.readFileSync(RECORDS_PATH, 'utf8'));
  return {
    nextId: Number(parsed.nextId) || (parsed.records?.length || 0) + 1,
    records: Array.isArray(parsed.records) ? parsed.records : [],
  };
}

function csvCell(value) {
  const str = value === undefined || value === null ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function writeCsv(records) {
  const lines = [CSV_HEADERS.map(csvCell).join(',')];
  for (const r of records) {
    lines.push(
      [
        r.date,
        r.cvTrack,
        r.company,
        r.role,
        r.location || '',
        r.workMode || '',
        r.matchScore ?? '',
        r.jobUrl || '',
        r.cvLink || '',
        r.status,
        r.notes || '',
      ]
        .map(csvCell)
        .join(',')
    );
  }
  fs.writeFileSync(CSV_PATH, `${lines.join('\n')}\n`, 'utf8');
}

function saveData(data) {
  fs.writeFileSync(RECORDS_PATH, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  writeCsv(data.records);
}

function parseFlags(args) {
  const flags = {};
  for (let i = 0; i < args.length; i += 1) {
    const token = args[i];
    if (!token.startsWith('--')) continue;
    const key = token.slice(2);
    const next = args[i + 1];
    if (next === undefined || next.startsWith('--')) {
      flags[key] = true;
    } else {
      flags[key] = next;
      i += 1;
    }
  }
  return flags;
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function cmdAdd(flags) {
  const track = resolveTrack(flags.cv);
  if (!track) {
    console.error('Error: --cv is required and must be "fullstack", "3d", or "hybrid".');
    process.exit(1);
  }
  if (!flags.company || !flags.role) {
    console.error('Error: --company and --role are required.');
    process.exit(1);
  }

  const data = loadRecords();
  const id = data.nextId;
  const now = new Date().toISOString();
  const record = {
    id,
    date: flags.date || todayIso(),
    cvTrack: track.label,
    company: String(flags.company).trim(),
    role: String(flags.role).trim(),
    location: flags.location ? String(flags.location).trim() : '',
    workMode: flags.mode ? String(flags.mode).trim() : '',
    matchScore: flags.score !== undefined ? Number(flags.score) : null,
    jobUrl: flags.url ? String(flags.url).trim() : '',
    cvLink: flags['cv-link'] ? String(flags['cv-link']).trim() : track.defaultLink,
    status: flags.status ? String(flags.status).trim() : 'Applied',
    notes: flags.notes ? String(flags.notes).trim() : '',
    updatedAt: now,
  };

  data.records.push(record);
  data.nextId = id + 1;
  saveData(data);

  console.log(`Logged application #${id} [${record.cvTrack}] -> ${record.company} (${record.role}) [${record.status}]`);
  console.log(`Updated: ${CSV_PATH}`);
}

function cmdUpdate(flags) {
  const id = Number(flags.id);
  if (!id) {
    console.error('Error: --id <number> is required.');
    process.exit(1);
  }
  const data = loadRecords();
  const record = data.records.find((r) => r.id === id);
  if (!record) {
    console.error(`Error: Application #${id} not found.`);
    process.exit(1);
  }

  if (flags.status !== undefined) record.status = String(flags.status).trim();
  if (flags.location !== undefined) record.location = String(flags.location).trim();
  if (flags.mode !== undefined) record.workMode = String(flags.mode).trim();
  if (flags.notes !== undefined) record.notes = String(flags.notes).trim();
  if (flags.score !== undefined) record.matchScore = Number(flags.score);
  if (flags['cv-link'] !== undefined) record.cvLink = String(flags['cv-link']).trim();
  if (flags.url !== undefined) record.jobUrl = String(flags.url).trim();
  record.updatedAt = new Date().toISOString();

  saveData(data);
  console.log(`Updated #${id} [${record.cvTrack}] ${record.company} (${record.role}) -> ${record.status}`);
}

function cmdList(flags) {
  const data = loadRecords();
  let rows = data.records;

  if (flags.cv) {
    const track = resolveTrack(flags.cv);
    if (!track) {
      console.error('Error: --cv filter must be "fullstack", "3d", or "hybrid".');
      process.exit(1);
    }
    rows = rows.filter((r) => r.cvTrack === track.label);
  }
  if (flags.status) {
    const target = String(flags.status).trim().toLowerCase();
    rows = rows.filter((r) => r.status.toLowerCase() === target);
  }
  if (flags.location) {
    const loc = String(flags.location).trim().toLowerCase();
    rows = rows.filter((r) => (r.location || '').toLowerCase().includes(loc));
  }

  if (rows.length === 0) {
    console.log('No application records match your filter.');
    return;
  }

  console.table(
    rows.map((r) => ({
      ID: r.id,
      Date: r.date,
      'CV Track': r.cvTrack,
      Company: r.company,
      Role: r.role,
      Location: r.location || '-',
      Mode: r.workMode || '-',
      Score: r.matchScore ?? '-',
      Status: r.status,
    }))
  );
}

function cmdStats() {
  const { records } = loadRecords();
  const tracks = ['Full Stack Web Developer', '3D Designer', 'Hybrid'];
  const summary = tracks.map((label) => {
    const subset = records.filter((r) => r.cvTrack === label);
    const countBy = (s) => subset.filter((r) => r.status.toLowerCase() === s).length;
    const interviews = countBy('interview') + countBy('screening') + countBy('offer');
    const appliedOrBeyond = subset.filter((r) => r.status.toLowerCase() !== 'ready for review').length;
    const responseRate = appliedOrBeyond > 0 ? `${Math.round((interviews / appliedOrBeyond) * 100)}%` : '0%';
    return {
      'CV Track': label,
      Total: subset.length,
      Review: countBy('ready for review'),
      Applied: countBy('applied'),
      Interviewing: countBy('screening') + countBy('interview'),
      Offers: countBy('offer'),
      Rejected: countBy('rejected'),
      'Response Rate': responseRate,
    };
  });

  console.log('\n=== Dual-CV Tracking Summary ===');
  console.table(summary);
}

function cmdExportCsv() {
  const { records } = loadRecords();
  writeCsv(records);
  console.log(`Exported ${records.length} record(s) to ${CSV_PATH}`);
}

function printHelp() {
  console.log(`Dual-CV Application Tracker

Commands:
  add         Log a new application
              --cv <fullstack|3d|hybrid> --company "<name>" --role "<title>"
              [--location "<Dubai|UAE|GCC|Bangalore|Remote>"] [--mode "<Remote|Hybrid|On-site>"]
              [--score <0-100>] [--url "<job_url>"] [--cv-link "<doc_url>"]
              [--status "<Applied|Ready for Review|...>"] [--notes "<text>"] [--date YYYY-MM-DD]
  update      Update an existing record
              --id <number> [--status "<status>"] [--location "<loc>"] [--mode "<mode>"] [--notes "<text>"] [--score <0-100>]
  list        Show logged records [--cv <fullstack|3d|hybrid>] [--status "<status>"] [--location "<text>"]
  stats       Show side-by-side metrics for Full Stack Web Developer vs 3D Designer
  export-csv  Write tracker/job-tracker.csv matching Google Sheets Job Tracker columns
`);
}

const [, , command, ...rest] = process.argv;
const flags = parseFlags(rest);

switch (command) {
  case 'add':
    cmdAdd(flags);
    break;
  case 'update':
    cmdUpdate(flags);
    break;
  case 'list':
    cmdList(flags);
    break;
  case 'stats':
    cmdStats();
    break;
  case 'export-csv':
    cmdExportCsv();
    break;
  default:
    printHelp();
    break;
}
