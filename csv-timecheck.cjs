'use strict';

const { readFileSync } = require('node:fs');
const { parseArgs } = require('node:util');

const help = `Check a CSV timestamp column for duplicates, ordering and gaps.

Usage: node csv-timecheck.cjs <file.csv> [--column timestamp] [--step-seconds 60]

  --column         Header of the timestamp column (default: timestamp)
  --step-seconds   Expected interval in seconds (optional)
  --help           Show this usage text
`;

const timestampPattern = /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/;

function parseCsv(text) {
  const csv = text.replace(/^\uFEFF/, '');
  const field = /(?:"((?:[^"]|"")*)"|([^,"\r\n]*))(,|\r\n|\n|\r|$)/y;
  const rows = [];
  let index = 0;
  let record = 1;
  while (index < csv.length) {
    const start = index;
    const fields = [];
    for (;;) {
      field.lastIndex = index;
      const match = field.exec(csv);
      if (!match) throw new Error(`Invalid CSV quoting at record ${record}.`);
      fields.push(match[1] === undefined ? match[2] : match[1].replaceAll('""', '"'));
      index = field.lastIndex;
      if (match[3] !== ',') break;
    }
    if (csv.slice(start, index).trim()) rows.push({ record, fields });
    record += 1;
  }
  if (!rows.length) throw new Error('The CSV is empty.');
  return rows;
}

function parseTimestamp(value) {
  const formatted = value.trim();
  const parts = timestampPattern.exec(formatted);
  if (!parts) return NaN;
  const midnight = new Date(`${parts[1]}T00:00:00Z`);
  if (!Number.isFinite(midnight.getTime()) || midnight.toISOString().slice(0, 10) !== parts[1]) return NaN;
  return Date.parse(formatted);
}

function checkTimestamps(rows, column, stepMs) {
  const [header, ...records] = rows;
  const headers = header.fields.map(value => value.trim());
  const columnIndex = headers.indexOf(column);
  if (columnIndex === -1) throw new Error(`Timestamp column '${column}' was not found.`);
  if (headers.lastIndexOf(column) !== columnIndex) throw new Error(`Timestamp column '${column}' appears more than once.`);

  const issues = [];
  const seen = new Map();
  let previous = null;
  for (const { record, fields } of records) {
    if (fields.length !== headers.length) throw new Error(`Unexpected column count at record ${record}.`);
    const value = fields[columnIndex];
    const time = parseTimestamp(value);
    if (!Number.isFinite(time)) {
      issues.push({ record, type: 'invalid_timestamp', value });
      continue;
    }
    if (seen.has(time)) {
      issues.push({ record, type: 'duplicate_timestamp', first_record: seen.get(time), value });
    } else {
      seen.set(time, record);
    }
    if (previous && time < previous.time) {
      issues.push({ record, type: 'out_of_order', previous_record: previous.record, value });
    } else if (previous && stepMs && time > previous.time) {
      const delta = time - previous.time;
      if (delta % stepMs !== 0) {
        issues.push({ record, type: 'irregular_interval', previous_record: previous.record, observed_seconds: delta / 1000 });
      } else if (delta > stepMs) {
        issues.push({ record, type: 'gap', previous_record: previous.record, missing_samples: delta / stepMs - 1 });
      }
    }
    previous = { time, record };
  }
  return { records: records.length, issues };
}

function main() {
  const { positionals, values } = parseArgs({ allowPositionals: true, options: {
    column: { type: 'string', default: 'timestamp' },
    'step-seconds': { type: 'string' },
    help: { type: 'boolean', short: 'h' },
  } });
  if (values.help) {
    process.stdout.write(help);
    return;
  }
  if (positionals.length !== 1) throw new Error('Provide one CSV file. Use --help for usage.');
  const seconds = values['step-seconds'];
  const stepMs = seconds === undefined ? null : Number(seconds) * 1000;
  if (seconds !== undefined && (!/^\d+$/.test(seconds) || !Number.isSafeInteger(stepMs) || stepMs <= 0)) {
    throw new Error('--step-seconds must be a positive integer within the supported range.');
  }
  const rows = parseCsv(readFileSync(positionals[0], 'utf8'));
  const result = checkTimestamps(rows, values.column, stepMs);
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  process.exitCode = result.issues.length ? 1 : 0;
}

try {
  main();
} catch (error) {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 2;
}
