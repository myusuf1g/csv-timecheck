# CSV Timecheck

Check the timestamps in a CSV file before importing or plotting a time series. CSV Timecheck reports invalid timestamps, duplicate instants, rows out of order, and gaps in regularly sampled data. It runs locally with Node.js 20 or later and has no dependencies to install.

## Quick start

```sh
node csv-timecheck.cjs sensor-readings.csv --step-seconds 60
```

The bundled file contains four synthetic sensor readings at one-minute intervals. It produces a JSON report with four records and an empty `issues` array.

```sh
node csv-timecheck.cjs my-data.csv --column recorded_at --step-seconds 300
node csv-timecheck.cjs --help
```

The first CSV record is the header. The timestamp column defaults to `timestamp`. Use `--column` to select a different header with the same capitalization. Timestamps must use ISO 8601 with an explicit time zone, such as `2026-01-06T09:00:00Z` or `2026-01-06T12:00:00+03:00`. The parser accepts quoted fields, including fields with embedded line breaks.

Use `--step-seconds` when you expect a fixed interval. It checks the spacing between adjacent valid timestamps that are in increasing order.

## Results and exit codes

The JSON report lists the number of `records` and the `issues` found.

| Issue | Meaning |
| --- | --- |
| `invalid_timestamp` | The value is missing or cannot be read as a timestamp with an explicit time zone. |
| `duplicate_timestamp` | Two records refer to the same instant, including equivalent time-zone offsets. |
| `out_of_order` | A valid timestamp is earlier than its predecessor. |
| `gap` | The spacing is an exact multiple of the expected interval and one or more samples are missing. |
| `irregular_interval` | The spacing is off the expected sampling interval. |

Exit code `0` means the check found no issues, `1` means it found issues, and `2` means the input or command could not be processed.
