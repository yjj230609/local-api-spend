# API Spend Monitor

A VS Code extension that shows Claude and Qwen API spending in CNY in the status bar and a detailed dashboard. It reads local usage logs, groups requests by Beijing time, and can export the filtered breakdown to Excel.

## Features

- Status bar totals for today, with a tooltip showing today's total, this month's total, unpriced requests, and read errors.
- Dashboard with today, this month, all-time, and latest-session cards; filtering by period, client, and text; grouping by model, project, date, session, or individual request; and Excel export.
- Local, incremental log parsing in a worker thread. Nothing is uploaded; the only network request is the optional DeepSeek balance lookup described below.
- Optional daily and monthly budget alerts.

## Data sources

The extension parses these local files when present:

- `~/.claude/projects/**/*.jsonl` — Claude Code session transcripts.
- `~/.qwen/usage/**/*.jsonl` — Qwen Code usage logs.
- `~/.qwen/projects/**/*.jsonl` and `~/.qwen/usage_record.jsonl` — Qwen session-to-project mapping.
- `~/.config/magpie/usage.jsonl` — local ledger written by the magpie gateway.

For DeepSeek requests routed through the magpie gateway, `usage.jsonl` is authoritative because it also contains requests that never appear in session transcripts (such as automatic mode checks and context compaction). Earlier or direct DeepSeek requests are read from Claude Code transcripts. Model names are normalized by stripping a `provider/` prefix and a trailing `[1m]` suffix before matching the price table. Claude transcript rows from the magpie era that are already covered by the gateway ledger are skipped to avoid double counting.

Today's DeepSeek amount can also be checked against `https://api.deepseek.com/user/balance`: the extension sends only the API key (never chat text) and derives the daily spend from the balance change. The key is resolved as follows:

- Direct DeepSeek setup: `~/.claude/settings.json` has `ANTHROPIC_BASE_URL=https://api.deepseek.com/anthropic` and a valid `sk-...` `ANTHROPIC_AUTH_TOKEN`.
- magpie gateway setup: when the base URL matches `~/.config/magpie/gateway.json` (or the gateway file is absent), the `deepseek` provider key in `~/.config/magpie/providers.json` is used.

Today's DeepSeek amount is the larger of the local ledger estimate and the balance difference: while the balance update lags, the local ledger gives a real-time value; spending from other clients or direct connections is captured by the balance difference. Other amounts are computed from local logs. Deleting logs reduces the reported totals.

## Pricing

Prices are estimated from the public [DeepSeek](https://api-docs.deepseek.com/zh-cn/quick_start/pricing/) and [Qwen](https://platform.qianwenai.com/docs/developer-guides/getting-started/pricing) price lists. The built-in schedule starts at the first month covered by local logs; it is not an official price-change date. Discounts, cache creation, other devices, and missing logs can cause differences from the real bill. Requests with no matching price are excluded from totals and counted as unpriced. Peak hours are determined from each request's Beijing time; the default holiday list pre-fills China's 2026 National Day holiday and can be extended in settings.

## Settings

Search for `localSpend` in Settings:

- `localSpend.dailyBudget`, `localSpend.monthlyBudget` — CNY budgets across both clients. Alerts are advisory and disabled when 0.
- `localSpend.prices` — custom price entries `[startDate, model, uncachedInput, cachedInput, output, peakDoubles]` in CNY per million tokens. For each request the latest entry whose `startDate` is on or before the request date wins; later entries on the same date take precedence.
- `localSpend.holidays` — dates that do not use peak pricing.

## Build and install

Requirements: VS Code `^1.100.0` and Node.js (for tests and packaging only).

```sh
node test.js
node build.js
code --install-extension local-api-spend-0.1.7.vsix --force
```

Reload the VS Code window after installing a new build.

## Limitations

- Estimates are not a substitute for the provider's bill. The platform bill is authoritative.
- The extension assumes the default log locations under the current user's home directory.
- The magpie ledger format and provider resolution reflect the magpie gateway configuration described above; other gateways are not read.
- Excel export includes filtered project paths and session IDs. Review the file before sharing it.

## License

MIT — see [LICENSE](LICENSE).
