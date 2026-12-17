"""Run the original source build and the ten handoff checks in a fresh local copy."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
PYTHON = sys.executable
BUILDER = "work/team4_integration/build_v12.py"
PREFLIGHT = ".agents/skills/qa-build-release/scripts/preflight.py"
SINGLE = "work/team4_integration/_build/v12_single.html"
PAGES = "dist/pages"


def suites():
    return [
        ("audit", "work/team6_audit/audit_all_characters.py", "--mode", "final", "--html", SINGLE),
        ("moves", "work/team6_audit/check_moves_v12.py"),
        ("combat", "work/team4_integration/test_v12_combat.py", SINGLE),
        ("audio", "work/team11_audio/test_audio_inject.py", SINGLE),
        ("stages", "work/team10_stages/test_stages_v12.py", SINGLE),
        ("animation", "work/team8_anim/test_anim_perf.py", SINGLE),
        ("online", "work/team5_netcode/test_online_2tab.py", SINGLE),
        ("perf-single", "work/team4_integration/test_v12_perf.py", SINGLE),
        ("perf-pages", "work/team4_integration/test_v12_perf.py", "--serve", PAGES),
        ("roster", "work/team13_v124_roster/test_v124_roster.py"),
    ]


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT, text=True).strip()


def copy_work(destination):
    # No stale ignored outputs or hard links. Audio injection regenerates a tracked JS file.
    for name in git("ls-files", "-z", "--", "work").split("\0"):
        if not name:
            continue
        source = ROOT / name
        if source.is_symlink() or not source.is_file():
            raise ValueError(f"Expected regular source file: {name}")
        target = destination / name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, target)


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def check_outputs(run):
    build = run / SINGLE
    pages = run / PAGES
    summary = json.loads((build.parent / "build_summary.json").read_text(encoding="utf-8"))
    for path in [build, build.parent / "base.html", pages / "index.html", pages / "sw.js",
                 pages / "assets/v12/manifest.json"]:
        if not path.stat().st_size:
            raise ValueError(f"Empty build output: {path}")
    if digest(build) != digest(run / "work/NARUTO_STORM_HD2D_85人連線版.html"):
        raise ValueError("Move verification and browser tests would use different builds")
    for mode in ("pages", "single"):
        statuses = summary[mode]["teams"]
        if len(statuses) != 5 or not all(s.startswith("ok ") for s in statuses.values()):
            raise ValueError(f"Incomplete {mode} injection: {statuses}")
    return {name: digest(run / name) for name in (SINGLE, PAGES + "/index.html")}


def main():
    if len(sys.argv) != 1:
        sys.exit("Usage: python3 scripts/qa.py (set STORM_UPLOAD_DIR to select V10 inputs)")
    if sys.flags.optimize or os.environ.get("PYTHONOPTIMIZE"):
        sys.exit("Assertions must be enabled for the Playwright suites")
    sys.path.insert(0, str(ROOT / "work/team4_integration"))
    from build_inputs import BASE_HTML, BASE_ASSETS, UPLOAD_DIR, preflight
    if preflight():
        return 2
    parent = ROOT / ".qa-runs"
    parent.mkdir(exist_ok=True)
    run = Path(tempfile.mkdtemp(dir=parent))
    print(f"Local QA directory: {run}", flush=True)
    copy_work(run)
    env = dict(os.environ, STORM_UPLOAD_DIR=str(UPLOAD_DIR))
    evidence = {
        "head": git("rev-parse", "HEAD"), "dirty": bool(git("status", "--porcelain")),
        "python": sys.version, "node": subprocess.check_output(["node", "-v"], text=True).strip(),
        "inputs": {p.name: digest(p) for p in (BASE_HTML, BASE_ASSETS)}, "steps": [],
    }
    return run_steps(run, env, evidence)


def run_steps(run, env, evidence):
    report = run / "qa.json"
    steps = [("strict", BUILDER, "--strict", "--mode", "both"), *suites()]
    for i, (name, *args) in enumerate(steps):
        log = run / f"{i:02d}-{name}.log"
        cmd = [PYTHON, *args]
        print(f"[{name}] {cmd} -> {log}", flush=True)
        with log.open("w") as out:
            rc = subprocess.run(cmd, cwd=run, env=env, stdout=out, stderr=subprocess.STDOUT).returncode
        step = {"name": name, "command": cmd, "returncode": rc, "log": log.name}
        evidence["steps"].append(step)
        if name == "strict" and rc == 0:
            try:
                evidence["outputs"] = check_outputs(run)
            except (OSError, KeyError, ValueError, TypeError) as exc:
                step["output_error"] = str(exc)
                print(exc, file=sys.stderr)
                rc = 1
                step["validation_failed"] = True
        report.write_text(json.dumps(evidence, indent=2, ensure_ascii=False), encoding="utf-8")
        if rc:
            print(f"STOP: {name} rc={rc}. See {log} and {report}", file=sys.stderr)
            return rc
    print("Strict both + 10/10 automated checks passed. Visual review and authorization still required.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
