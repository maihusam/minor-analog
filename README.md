# Analog

Offline, AI-assisted security log analysis for isolated networks. Import a CSV of logs: eight rules look for suspicious patterns, related alerts are grouped into incidents, and a small local model (through Ollama) explains each alert in plain language. Nothing leaves the machine.

![Overview](../docs/screens/overview.png)

## What it does

1. **Imports** a CSV log file (file picker, drag and drop, or the bundled sample) and rejects bad rows with a reason instead of failing.
2. **Detects** eight patterns with deterministic, auditable rules and links every alert to the exact events behind it.
3. **Explains** each alert in two or three sentences using a local model. The model never decides what is an alert; its text is labelled advisory, and a standard description is shown if the model is unavailable.
4. **Helps you work the case**: timeline with one lane per rule, incidents (related alerts grouped), status and notes per alert, and a PDF or HTML report.

## Run it

**The portable app (Windows 10/11):** run `Analog-1.0.0-portable.exe`. Nothing to install. On the first screen choose **Try the sample dataset**, or drop your own CSV on the window.

**From source** (Node.js 22 or newer, and [pnpm](https://pnpm.io)):

```
pnpm install
pnpm dev                 # development window
pnpm test             # 40 automated tests
pnpm build:win       # builds dist/Analog-1.0.0-portable.exe
```

**For explanations**, install [Ollama](https://ollama.com) and pull a model, for example `ollama pull qwen2.5:0.5b`. Without Ollama everything else works and alerts show a standard description. Pick the model from the Ollama pill in the top bar, and use *Rewrite all explanations* to compare models.

## The CSV

Required columns: `Timestamp`, `User`, `ClientIP`, `EventType`. Optional: `DestinationPort` (enables R3), `Location` (R5), `FilePath` (R7), `Service`, `Message`. Header names are matched loosely, and event types are normalised (`failed login`, `LOGIN_FAILED` and `auth failure` mean the same). Timestamps without a time zone are read as UTC.

A rule whose columns are missing is **skipped and reported**, never treated as "all clear".

## The eight rules

| | Rule | Default threshold | Severity |
|---|---|---|---|
| R1 | Repeated failed logins | 5 failures for one user within 5 min | high |
| R2 | Login succeeded after failures | 3 or more failures within 10 min, then a success | critical |
| R3 | Port scan | one IP probes 3 or more of ports 21, 22, 25, 3389 within 2 min | high |
| R4 | Log volume spike | a minute above 5x the typical minute for that hour of day | medium |
| R5 | Location change | one user logs in from two places within 30 min | high |
| R6 | Many IPs, one account | 3 or more IPs for one user within 60 min | medium |
| R7 | Restricted file access | access to a restricted path (`/etc/shadow`, `C:\Secrets`, ...) | critical |
| R8 | Unexpected shutdown or restart | shutdown with no planned-shutdown record, or a crash-like message | medium |

All thresholds live in `src/main/config.js`.

## Results

Measured on a synthetic dataset (20,000 events, one planted example of each pattern) and generated larger files. Full numbers are in [../docs/07_TEST_PLAN.md](../docs/07_TEST_PLAN.md).

| | |
|---|---|
| Tests | 40 automated tests pass, covering the 12 planned cases |
| Detection | 9 of 9 planted alerts found, 0 false alerts |
| Speed | 1,000,000 events imported and analysed in about 9 s |
| Memory | about 1.5 GB at 1,000,000 events |

## Useful commands

| Command | What it does |
|---|---|
| `pnpm gen:data` | Regenerate `sample-data/logs.csv` and the broken-file fixtures |
| `pnpm gen:big` | A 500,000-row file for scale tests |
| `pnpm bench` | Time parse, detect, save and query at 100k, 500k and 1M rows |
| `pnpm shots` | Screenshots of every screen into `.shots/` |

## Limits

- About 1,000,000 events per file (events are held in memory during analysis).
- Thresholds were set on synthetic data and need calibrating on real logs.
- The offline claim was verified against a loopback-only model server, not yet on a machine with networking disabled.
- A small model writes short explanations that are sometimes imperfect. Treat them as hints, not findings.
- Detection is rule-based and is not a replacement for a SIEM.

## More

Design, data model, rules and the user guide are in [`../docs/`](../docs/README.md).
