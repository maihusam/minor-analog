# LogGuard

Offline, AI-assisted security log analysis for isolated networks. Import a CSV of logs; eight rules look for suspicious patterns, related alerts are grouped into incidents, and a small local model (through Ollama) explains each one in plain language. Nothing leaves the machine.

![Overview](../docs/screens/dark-1-overview.png)

## Run it

```
npm install
npm run dev          # development window
npm test             # 40 automated tests
npm run build:win    # dist/LogGuard-1.0.0-portable.exe
```

Needs Node 22+ (built with 24). To get explanations, install [Ollama](https://ollama.com) and pull a model, for example `ollama pull qwen2.5:0.5b`. Without it everything works and alerts show a standard description.

First run: choose **Try the sample dataset**, or drop your own CSV on the window.

## The CSV

Required columns: `Timestamp, User, ClientIP, EventType`. Optional: `DestinationPort` (unlocks R3), `Location` (R5), `FilePath` (R7), `Service`, `Message`. Header names are matched loosely, and event types are normalised (`failed login`, `LOGIN_FAILED` and `auth failure` all mean the same). A rule whose columns are missing is skipped and reported, never treated as "all clear".

## The eight rules

| | Rule | Severity |
|---|---|---|
| R1 | 5+ failed logins for one user in 5 min | high |
| R2 | Login succeeds after 3+ failures in 10 min | critical |
| R3 | One IP probes 3+ of ports 21, 22, 25, 3389 in 2 min | high |
| R4 | A minute far above that hour's usual volume | medium |
| R5 | One user logs in from two places within 30 min | high |
| R6 | One user from 3+ IPs within an hour | medium |
| R7 | Access to a restricted path (`/etc/shadow`, `C:\Secrets`, ...) | critical |
| R8 | Shutdown with no planned-shutdown record, or a crash-like message | medium |

Every threshold is in `src/main/config.js`. **Rules decide; the model only explains.** It cannot change whether an alert fires, and its output is always labelled advisory.

## Useful scripts

| Command | What it does |
|---|---|
| `npm run gen:data` | Regenerate `sample-data/logs.csv` (20,000 rows, one planted example of each rule) and the broken-file fixtures |
| `npm run gen:big` | A 500,000 row file for scale tests |
| `npm run bench` | Time parse, detect, save and query at 100k, 500k and 1M rows |
| `npm run shots` | Screenshots of every screen in both themes into `.shots/` |

## Choosing a model

Open the Ollama pill in the top bar, pick any installed model, then *Rewrite all explanations with this model*. Each explanation shows the model name and how long it took, so models can be compared side by side.

## Limits

About 1M rows at a time (1.5 GB of memory). Thresholds were set on synthetic data and need calibrating on real logs. A 0.5B model writes short, sometimes imperfect explanations; treat them as hints. Detection is rule-based and does not replace a SIEM. Docs live in `../docs/`.
