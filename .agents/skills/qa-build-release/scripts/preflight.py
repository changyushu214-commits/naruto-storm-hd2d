"""Check original build prerequisites without building or deploying."""
from pathlib import Path
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[4] / "work" / "team4_integration"))
from build_inputs import preflight

if __name__ == "__main__":
    raise SystemExit(preflight())
