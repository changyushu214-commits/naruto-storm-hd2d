"""Source-independent CI. No V10 files, network, gameplay or release required."""
import contextlib
import io
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

import qa


class BuildChecks(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        tmp = tempfile.TemporaryDirectory(prefix="B1 build ")
        cls.addClassCleanup(tmp.cleanup)
        cls.run_dir = Path(tmp.name).resolve()
        qa.copy_work(cls.run_dir)
        for script in (qa.PREFLIGHT, "scripts/qa.py"):
            target = cls.run_dir / script
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(qa.ROOT / script, target)
        cls.work = cls.run_dir / "work"
        sys.path.insert(0, str(cls.work / "team4_integration"))
        import build_v12
        cls.builder = build_v12

    def test_missing_inputs_stop_before_build(self):
        missing = self.run_dir / "no inputs"
        env = dict(os.environ, STORM_UPLOAD_DIR=str(missing))
        for args in ([qa.PREFLIGHT], [qa.BUILDER, "--strict", "--mode", "both"], ["scripts/qa.py"]):
            result = subprocess.run([sys.executable, self.run_dir / args[0], *args[1:]], cwd=self.run_dir,
                                    env=env, text=True, capture_output=True)
            self.assertEqual(result.returncode, 2, result.stderr)
            for name in ("naruto_storm_30_hd2d.html", "assets_85_v10_hd2d.json"):
                self.assertIn(str(missing / name), result.stderr)

        self.assertFalse((self.work / "team4_integration/_build").exists())
        self.assertFalse((self.run_dir / qa.PAGES).exists())

    def test_strict_requires_full_fresh_build(self):
        for args in (["--strict", "--skip-core"], ["--strict", "--only", "team8_anim"],
                     ["--test", "--mode", "single"]):
            result = subprocess.run([sys.executable, qa.BUILDER, *args], cwd=self.run_dir,
                                    text=True, capture_output=True)
            self.assertEqual(result.returncode, 2)
            self.assertIn("requires", result.stderr)

    def test_hash_guard_rejects_wrong_files(self):
        # Point the verifier at existing, unrelated files with deliberately wrong hashes.
        wrong = {"requirements-qa.txt": "0" * 64, ".gitignore": "0" * 64}
        with patch("build_inputs.DIGESTS", wrong), contextlib.redirect_stderr(io.StringIO()) as log:
            from build_inputs import preflight
            self.assertEqual(preflight(qa.ROOT), 2)
            self.assertEqual(log.getvalue().count("SHA-256 mismatch"), len(wrong))

    def test_runner_rejects_missing_outputs_and_stops(self):
        # A zero process status alone cannot qualify a stale or incomplete build.
        with tempfile.TemporaryDirectory() as tmp, patch("qa.subprocess.run") as invoke:
            invoke.return_value.returncode = 0
            with contextlib.redirect_stderr(io.StringIO()), contextlib.redirect_stdout(io.StringIO()):
                rc = qa.run_steps(Path(tmp), {}, {"steps": []})
            self.assertEqual(rc, 1)
            invoke.assert_called_once()
            step = json.loads((Path(tmp) / "qa.json").read_text())["steps"][0]
            self.assertEqual(step["name"], "strict")
            self.assertIn("output_error", step)

    def test_invalid_inputs(self):
        from build_inputs import input_errors
        errors = list(input_errors(self.work / "team8_anim/preview.html",
                                   self.work / "team8_anim/atlas48/manifest.json"))
        self.assertEqual(len(errors), 4)

    def test_sources(self):
        anim = self.work / "team8_anim"
        rows = json.loads((anim / "openai_handoff/manifest_96.json").read_text())["characters"]
        ids = {row["id"] for row in rows}
        self.assertEqual(len(rows), 96)
        self.assertEqual(len(ids), 96)
        for row in rows:
            for key in ("base_sheet", "anchor_card"):
                path = self.run_dir / row[key]
                self.assertGreater(path.stat().st_size, 0)
                self.assertEqual(path.stem, row["id"] + ("_anchor" if key == "anchor_card" else ""))
        for folder in ("atlas48", "atlas48_single"):
            atlas = anim / folder
            forms = json.loads((atlas / "manifest.json").read_text())["forms"]
            self.assertEqual(set(forms), ids - {"zabuza", "yamato"})
            for form in forms:
                self.assertGreater((atlas / f"{form}.webp").stat().st_size, 0)

    def test_handoff_commands(self):
        suites = qa.suites()
        self.assertEqual([s[0] for s in suites], [
            "audit", "moves", "combat", "audio", "stages", "animation", "online",
            "perf-single", "perf-pages", "roster"])
        for script in {qa.BUILDER, *[s[1] for s in suites], "work/team4_integration/build_game.py"}:
            src = (self.run_dir / script).read_text(encoding="utf-8")
            compile(src, script, "exec")
            self.assertNotIn("/home/antigravity/", src)
        for js in self.work.glob("*/*.js"):
            subprocess.run(["node", "--check", js], check=True)

    def test_missing_injector_is_fatal_in_strict_mode(self):
        with patch.object(self.builder, "load_inject", return_value=None):
            with contextlib.redirect_stderr(io.StringIO()), contextlib.redirect_stdout(io.StringIO()):
                with self.assertRaises(FileNotFoundError):
                    self.builder.build_mode("single", "", [], strict=True)

    def test_packaging_contract(self):
        # Exercise the injection API only. This isolated fragment has no game core.
        builder = self.builder
        self.assertEqual(builder.WORK_DIR, self.work.resolve())
        fragment = "<head></head>" + builder.pkg.MAIN_SCRIPT_MARKER + "\nconst sfx = new SoundEngine();\n})();</script>"
        for mode in ("pages", "single"):
            html, ctx, status = builder.build_mode(mode, fragment, [], strict=True)
            self.assertEqual(len(status), 5)
            self.assertTrue(all(s.startswith("ok ") for s in status.values()))
            self.assertTrue(builder.node_check_all(html, mode))
            self.assertEqual(sum(k.startswith("vfx_hd/") for k in ctx.assets), 437)
            self.assertEqual(sum(k.startswith("anim48/") and k.endswith(".webp") for k in ctx.assets), 94)
            if mode == "pages":
                pages = self.run_dir / "pages"
                builder.pkg.write_pages(html, ctx, pages)
                assets = pages / "assets/v12"
                manifest = json.loads((assets / "manifest.json").read_text())
                self.assertEqual(manifest, ctx.manifest())
                for key, item in ctx.assets.items():
                    self.assertEqual((assets / key).read_bytes(), item["data"])
            else:
                embedded = html.split('<template id="v12-embed">', 1)[1].split('</template>', 1)[0]
                self.assertEqual(set(json.loads(embedded)), set(ctx.assets))


if __name__ == "__main__":
    unittest.main(verbosity=2)
