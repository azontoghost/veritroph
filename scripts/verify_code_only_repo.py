"""Verify repository .gitignore and code-only Git branch hygiene without altering local files."""

from __future__ import annotations

import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

REQUIRED_IGNORES = [
    "paper/",
    "docs/",
    "submission/",
    "manuscript/",
    "output/",
    "figures/",
    "data/raw/",
    "data/empirical/",
    "data/databank/",
    "*private*",
    "*confidential*",
    "*secret*",
    ".env*",
    "*.pem",
    "*.key",
    "*.parquet",
    "*.dta",
    "*.pdf",
    "*.tex",
    "*.bib",
    "*.docx",
    "*.doc",
    "*.pptx",
    "*.xlsx",
    "*.png",
]

FORBIDDEN_PREFIXES = (
    "paper/",
    "docs/",
    "submission/",
    "manuscript/",
    "output/",
    "figures/",
    "data/raw/",
    "data/empirical/",
    "data/databank/",
)

FORBIDDEN_EXTS = (
    ".parquet",
    ".dta",
    ".rds",
    ".rdata",
    ".pdf",
    ".tex",
    ".bib",
    ".docx",
    ".doc",
    ".pptx",
    ".xlsx",
    ".png",
    ".jpg",
    ".jpeg",
    ".mp4",
    ".zip",
    ".env",
    ".pem",
    ".key",
)


def main() -> int:
    gi_path = ROOT / ".gitignore"
    assert gi_path.exists(), ".gitignore missing!"
    gi_txt = gi_path.read_text(encoding="utf-8")
    missing = [pat for pat in REQUIRED_IGNORES if pat not in gi_txt]
    assert not missing, f"Missing required code-only .gitignore patterns: {missing}"

    if (ROOT / ".git").exists():
        branch = subprocess.check_output(
            ["git", "rev-parse", "--abbrev-ref", "HEAD"], cwd=ROOT, text=True
        ).strip()
        if branch == "local-full-archive":
            raise AssertionError("Active branch should not be local-full-archive for release checks.")
        out = subprocess.check_output(["git", "ls-files"], cwd=ROOT, text=True)
        for line in out.splitlines():
            low = line.lower()
            if low.startswith(FORBIDDEN_PREFIXES) or any(low.endswith(ext) for ext in FORBIDDEN_EXTS):
                raise AssertionError(f"Forbidden non-code file tracked in Git index ({branch}): {line}")

    print("[VERITROPH Hygiene] Code-only .gitignore and Git index policy verified cleanly.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
