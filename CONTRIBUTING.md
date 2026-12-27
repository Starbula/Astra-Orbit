# Contributing to Astra Orbit

Follow [Run from source](README.md#run-from-source) in a fresh Windows checkout. Do not use a personal session, clipboard or real microphone for automated tests.

## Where to start

| Path | Responsibility |
| --- | --- |
| `dev_start.py`, `app/display.py`, `app/main.py` | Startup checks, Windows desktop and local WebEngine view |
| `app/web/` | Interface, animation and artwork |
| `app/host.py` | Qt boundary, local resources and connection prompts |
| `astra_bridge.py`, `app/cli_wrapper.py`, `app/bridge.py` | Source entry point, packaged helper and command protocol |
| `app/storage.py`, `app/boards.py`, `app/rapport.py` | Session transactions, per-run history and local summaries |
| `app/Join.txt`, `app/Integration.md` | Copied instructions and protocol reference |
| `app/tests/`, `checks/` | Unit, command-line and offscreen UI checks |
| `speech/` | Optional Windows speech helper |

## Before submitting changes

Keep setup and connection commands in sync with the [manual prompt](README.md#manual-connection-prompt). Include a regression test when fixing a bug. Run these commands from the repository root.

```powershell
.\.venv\Scripts\python.exe -B verify.py
```

The runner starts a separate process for each integration check. Some tests write images to `captures/` using disposable sessions. For a single check run, for example, `.\.venv\Scripts\python.exe -B checks\verify_worker.py`. With FFmpeg on PATH, `checks/demo.py` can record a silent demonstration using isolated test data.

After a [portable build](README.md#build-a-portable-exe), check the compiled bridge and desktop separately.

```powershell
.\.venv\Scripts\python.exe -B checks\verify_worker.py --packaged
.\verify.ps1
```

The portable check copies the app into a temporary directory, renders the built-in preview and compares the window’s session ID with the exported bridge’s session ID. These tests do not verify physical microphones or monitor placement.

Use a small pull request explaining the user-visible change and how you tested it. Leave local data, credentials, personal paths, executables and build output out of commits. When reporting a problem, use the app version, Windows version and minimal reproduction steps. Redact session IDs, file paths, messages and screenshots.
