"""Emit only allowlisted test names and fixed failure categories to Actions."""

import pathlib
import re
import sys


def summarize(log: str, allowed_names: set[str]) -> list[str]:
    details = []
    safe_names = {name for name in allowed_names
                  if re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9 .,_()/\-]{0,119}', name)}

    for raw in log.splitlines():
        line = re.sub(r'\x1b\[[0-9;]*[A-Za-z]', '', raw).strip()
        if re.match(r'^Chrome Headless [0-9.]+ \([^)]+\): Executed \d+ of \d+ DISCONNECTED(?:\s|$)', line):
            if 'Chrome disconnected' not in details:
                details.append('Chrome disconnected')
        match = re.fullmatch(r'Chrome Headless [0-9.]+ \([^)]+\) (.+) FAILED', line)
        if match and match.group(1) in safe_names and match.group(1) not in details:
            details.append(match.group(1))

    if not details:
        details.append('no safe diagnostic available')
    return ['::error::Game tests failed: ' + detail for detail in details[:8]]


def main() -> None:
    root = pathlib.Path(__file__).resolve().parents[1]
    names = set()
    for spec in (root / 'src').rglob('*.spec.ts'):
        text = spec.read_text(errors='replace')
        suite = re.search(r"\bdescribe\(\s*['\"]([^'\"\n]+)['\"]", text)
        if suite:
            names.update(suite.group(1) + ' ' + title for title in
                         re.findall(r"\bit\(\s*['\"]([^'\"\n]+)['\"]", text))
    log = pathlib.Path(sys.argv[1]).read_text(errors='replace')
    for annotation in summarize(log, names):
        print(annotation)


if __name__ == '__main__':
    main()
