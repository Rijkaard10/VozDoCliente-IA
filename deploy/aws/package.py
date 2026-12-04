"""Build a Lambda Python 3.12 x86-64 archive from the current checkout."""

import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / ".artifacts/vozdocliente-lambda"


def main():
    npm = shutil.which("npm.cmd" if os.name == "nt" else "npm")
    if not npm:
        raise SystemExit("Instale o Node.js e o npm para gerar o frontend.")
    subprocess.run([npm, "run", "build"], cwd=ROOT, check=True)
    OUTPUT.parent.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=OUTPUT.parent) as directory:
        stage = Path(directory)
        subprocess.run([
            sys.executable, "-m", "pip", "install",
            "--only-binary=:all:", "--implementation", "cp", "--python-version", "3.12",
            "--platform", "manylinux_2_34_x86_64", "--platform", "manylinux_2_28_x86_64",
            "--platform", "manylinux2014_x86_64", "--target", str(stage), "--no-compile",
            "-r", str(ROOT / "deploy/aws/requirements.txt"),
        ], cwd=ROOT, check=True)
        shutil.copytree(ROOT / "backend", stage / "backend", ignore=shutil.ignore_patterns("__pycache__"))
        shutil.copytree(ROOT / "dist", stage / "dist")
        for source in ("docs/openapi.json", "public/favicon.svg"):
            destination = stage / source
            destination.parent.mkdir(exist_ok=True)
            shutil.copy2(ROOT / source, destination)
        filename = Path(shutil.make_archive(str(OUTPUT), "zip", stage))
    print(f"{filename} ({filename.stat().st_size / 1024**2:.1f} MiB)")
    if filename.stat().st_size >= 50 * 1024**2:
        raise SystemExit("O arquivo excede o limite de upload direto do Lambda.")


if __name__ == "__main__":
    main()
