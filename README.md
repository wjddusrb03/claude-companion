<p align="center">
  <img src="icon.png" alt="Claude Companion" width="120">
</p>

<h1 align="center">Claude Companion</h1>

<p align="center">
  <strong>A real-time desktop widget that tracks your Claude Code usage</strong><br>
  Token costs, tool breakdowns, daily streaks — all in a beautiful floating widget.
</p>

<p align="center">
  <a href="#features">Features</a> &bull;
  <a href="#installation">Installation</a> &bull;
  <a href="#how-it-works">How It Works</a> &bull;
  <a href="#configuration">Configuration</a> &bull;
  <a href="#한국어">한국어</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/platform-Windows-blue?style=flat-square" alt="Platform">
  <img src="https://img.shields.io/badge/electron-33-47848F?style=flat-square&logo=electron" alt="Electron">
  <img src="https://img.shields.io/badge/license-MIT-green?style=flat-square" alt="License">
  <img src="https://img.shields.io/badge/Claude_Code-Hooks_API-D4956B?style=flat-square" alt="Claude Code Hooks">
</p>

---

<p align="center">
  <img src="screenshots/screenshot-warm.png" alt="Claude Companion Widget - Warm Theme" width="300">
  &nbsp;&nbsp;&nbsp;
  <img src="screenshots/screenshot-dark.png" alt="Claude Companion Widget - Dark Theme" width="300">
</p>

## Why?

If you use Claude Code daily, you've probably wondered:

- **"How much am I spending today?"** — Token costs add up fast with Opus.
- **"Which tools is Claude using the most?"** — Are you Edit-heavy or Bash-heavy?
- **"How long have I been coding?"** — Time flies when Claude is pair-programming.

**Claude Companion** answers all of these in a small, always-on-top desktop widget that updates in real-time as you work.

## Features

### Real-Time Dashboard
Live stats that update with every Claude Code interaction — responses, tool uses, code edits, and active time.

<p align="center">
  <img src="screenshots/screenshot-stats.png" alt="Stats Overview" width="300">
</p>

### Token & Cost Tracking
See exactly how many tokens you're using (input, output, cache) and the estimated cost. Supports all Claude models with accurate per-model pricing.

### Tool Breakdown
Visual bar chart showing which tools Claude uses most — Edit, Bash, Read, Write, Search (Grep+Glob), and Agent.

### Daily & Weekly Analytics
Click any day in the weekly chart to see detailed stats: hourly activity heatmap, peak usage time, per-day tool breakdown, and token details.

<p align="center">
  <img src="screenshots/screenshot-detail.png" alt="Day Detail View" width="300">
</p>

### Settings & Customization
- **3 Size Presets** — Small, Medium, Large
- **2 Themes** — Warm (light) and Dark
- **Adjustable Opacity** — 30% to 100%
- **Always on Top** — Toggle floating behavior
- **Daily Budget** — Set a spending limit with color-coded progress bar

### Pixel Art Mascot
A cute Claude mascot with mood states — sleepy when idle, happy when active, excited when you're on a roll.

### Streak Tracking
Track your daily coding streak. Keep the flame alive!

### Copy Stats
One-click copy of your daily stats to clipboard — great for sharing or logging.

## Installation

### Quick Start (Portable)

1. **Download** `ClaudeCompanion.exe` from [Releases](../../releases)
2. **Run** it — no installation needed
3. **Set up hooks** — run the setup command below

### Setup Claude Code Hooks

Claude Companion receives data through [Claude Code Hooks](https://docs.anthropic.com/en/docs/claude-code/hooks). Add these hooks to your `~/.claude/settings.json`:

<details>
<summary><strong>Click to expand hooks configuration</strong></summary>

```json
{
  "hooks": {
    "Stop": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "curl -s -X POST http://127.0.0.1:9878/event -H \"Content-Type: application/json\" -d \"{\\\"type\\\":\\\"stop\\\"}\" > /dev/null 2>&1 || true"
          },
          {
            "type": "command",
            "command": "node ~/.claude/parse-usage.js 2>/dev/null || true"
          }
        ]
      }
    ],
    "StopFailure": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "curl -s -X POST http://127.0.0.1:9878/event -H \"Content-Type: application/json\" -d \"{\\\"type\\\":\\\"error\\\"}\" > /dev/null 2>&1 || true"
          }
        ]
      }
    ],
    "Notification": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "curl -s -X POST http://127.0.0.1:9878/event -H \"Content-Type: application/json\" -d \"{\\\"type\\\":\\\"notification\\\"}\" > /dev/null 2>&1 || true"
          }
        ]
      }
    ],
    "SessionStart": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "curl -s -X POST http://127.0.0.1:9878/event -H \"Content-Type: application/json\" -d \"{\\\"type\\\":\\\"session\\\"}\" > /dev/null 2>&1 || true"
          }
        ]
      }
    ],
    "PostToolUse": [
      { "matcher": "Edit", "hooks": [{ "type": "command", "command": "curl -s -X POST http://127.0.0.1:9878/event -H \"Content-Type: application/json\" -d \"{\\\"type\\\":\\\"tool\\\",\\\"detail\\\":\\\"edit\\\"}\" > /dev/null 2>&1 || true" }] },
      { "matcher": "Write", "hooks": [{ "type": "command", "command": "curl -s -X POST http://127.0.0.1:9878/event -H \"Content-Type: application/json\" -d \"{\\\"type\\\":\\\"tool\\\",\\\"detail\\\":\\\"write\\\"}\" > /dev/null 2>&1 || true" }] },
      { "matcher": "Bash", "hooks": [{ "type": "command", "command": "curl -s -X POST http://127.0.0.1:9878/event -H \"Content-Type: application/json\" -d \"{\\\"type\\\":\\\"tool\\\",\\\"detail\\\":\\\"bash\\\"}\" > /dev/null 2>&1 || true" }] },
      { "matcher": "Grep", "hooks": [{ "type": "command", "command": "curl -s -X POST http://127.0.0.1:9878/event -H \"Content-Type: application/json\" -d \"{\\\"type\\\":\\\"tool\\\",\\\"detail\\\":\\\"grep\\\"}\" > /dev/null 2>&1 || true" }] },
      { "matcher": "Glob", "hooks": [{ "type": "command", "command": "curl -s -X POST http://127.0.0.1:9878/event -H \"Content-Type: application/json\" -d \"{\\\"type\\\":\\\"tool\\\",\\\"detail\\\":\\\"glob\\\"}\" > /dev/null 2>&1 || true" }] },
      { "matcher": "Read", "hooks": [{ "type": "command", "command": "curl -s -X POST http://127.0.0.1:9878/event -H \"Content-Type: application/json\" -d \"{\\\"type\\\":\\\"tool\\\",\\\"detail\\\":\\\"read\\\"}\" > /dev/null 2>&1 || true" }] },
      { "matcher": "Agent", "hooks": [{ "type": "command", "command": "curl -s -X POST http://127.0.0.1:9878/event -H \"Content-Type: application/json\" -d \"{\\\"type\\\":\\\"tool\\\",\\\"detail\\\":\\\"agent\\\"}\" > /dev/null 2>&1 || true" }] }
    ]
  }
}
```

</details>

Then copy `parse-usage.js` to `~/.claude/`:

```bash
cp parse-usage.js ~/.claude/parse-usage.js
```

### Build from Source

```bash
git clone https://github.com/wjddusrb03/claude-companion.git
cd claude-companion
npm install
npm start          # Run in dev mode
npm run build      # Build portable exe
```

## How It Works

```
Claude Code ──(hooks)──> HTTP POST ──> Claude Companion (port 9878)
                │                              │
                │  Stop hook                   ├── Records events
                │  Tool hooks                  ├── Accumulates tokens
                │  Session hook                ├── Updates widget UI
                │                              └── Persists to AppData
                │
                └──(stdin)──> parse-usage.js ──> POST /event (usage data)
                              Reads JSONL transcript
                              Sums tokens & costs
```

| Hook | What it tracks |
|------|---------------|
| `Stop` | Response count + token usage via `parse-usage.js` |
| `PostToolUse` | Tool breakdown (Edit, Bash, Read, Write, Grep, Glob, Agent) |
| `SessionStart` | Session count + hourly activity |
| `StopFailure` | Error count |
| `Notification` | Notification count |

### Token Pricing

Costs are calculated using official Anthropic pricing:

| Model | Input | Output | Cache Write | Cache Read |
|-------|-------|--------|-------------|------------|
| Claude Opus 4 | $15/M | $75/M | $18.75/M | $1.50/M |
| Claude Sonnet 4 | $3/M | $15/M | $3.75/M | $0.30/M |
| Claude Haiku 3.5 | $0.80/M | $4/M | $1/M | $0.08/M |

## Configuration

### Widget Settings (via gear icon)

| Setting | Options | Default |
|---------|---------|---------|
| Size | Small / Medium / Large | Medium |
| Theme | Warm / Dark | Warm |
| Opacity | 30% - 100% | 92% |
| Always on Top | On / Off | On |
| Daily Budget | $0 - $999 | Off |

### Data Storage

All data is stored locally in `%APPDATA%/claude-companion/`:

- `claude-companion-stats.json` — Daily usage statistics (90-day retention)
- `claude-companion-config.json` — Widget settings
- `claude-companion-meta.json` — Streak data

### HTTP API

The companion exposes a local API on `http://127.0.0.1:9878`:

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/health` | GET | Health check |
| `/stats` | GET | Today's statistics |
| `/weekly` | GET | 7-day summary |
| `/event` | POST | Record an event |

## Tech Stack

- **Electron** — Frameless, transparent desktop widget
- **Node.js** — HTTP server + stats engine
- **Claude Code Hooks** — Real-time event stream
- **Pixel Art** — Hand-crafted canvas rendering

## Contributing

Found a bug? Have a feature idea? [Open an issue](../../issues) — contributions are welcome!

## License

MIT

---

<a name="한국어"></a>
## 한국어

### Claude Companion이란?

Claude Code 사용량을 실시간으로 추적하는 데스크톱 위젯입니다.

**주요 기능:**
- 실시간 토큰 사용량 및 예상 비용 표시
- 도구별 사용 현황 (Edit, Bash, Read 등)
- 일별/주별 통계 및 시간대별 활동 차트
- 일일 예산 설정 및 추적
- 어제 대비 비용 트렌드 (↑↓)
- 연속 사용일(Streak) 추적
- Warm/Dark 테마 및 3단계 크기 조절

### 설치 방법

1. [Releases](../../releases)에서 `ClaudeCompanion.exe` 다운로드
2. 실행 (설치 불필요)
3. `~/.claude/settings.json`에 위의 hooks 설정 추가
4. `parse-usage.js`를 `~/.claude/` 폴더에 복사

### 작동 방식

Claude Code의 [Hooks API](https://docs.anthropic.com/en/docs/claude-code/hooks)를 활용합니다. Claude Code가 응답하거나 도구를 사용할 때마다 hook이 발동되어 Companion 위젯으로 데이터를 전송합니다. 토큰 사용량은 Stop hook에서 트랜스크립트 JSONL 파일을 파싱하여 계산합니다.

### 문의 및 피드백

버그를 발견하셨거나 기능 제안이 있으시면 [이슈](../../issues)를 등록해주세요!

---

<p align="center">
  Built with Claude Code + Claude Companion<br>
  <sub>Yes, this project was built while being tracked by itself.</sub>
</p>
