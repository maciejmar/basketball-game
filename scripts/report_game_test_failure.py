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
        if re.match(r'^Chrome Headless [0-9.]+ \([^)]+\): Executed \d+ of \d+(?: \(\d+ FAILED\))? DISCONNECTED(?:\s|$)', line):
            if 'Chrome disconnected' not in details:
                details.append('Chrome disconnected')
        if re.match(r'^Chrome Headless [0-9.]+ \([^)]+\): Executed \d+ of \d+ \([1-9]\d* FAILED\)(?:\s|$)', line):
            if 'test assertions failed' not in details:
                details.append('test assertions failed')
        if re.match(r'^Error: Cannot find module(?:\s|$)', line):
            if 'test runner setup failed' not in details:
                details.append('test runner setup failed')
        if re.match(r'^\d{2} \d{2} \d{4} [\d:.]+:ERROR \[launcher\]: Cannot start Chrome(?:\s|$)', line):
            if 'Chrome failed to launch' not in details:
                details.append('Chrome failed to launch')
        match = re.fullmatch(r'Chrome Headless [0-9.]+ \([^)]+\) (.+) FAILED', line)
        if match and match.group(1) in safe_names and match.group(1) not in details:
            details.append(match.group(1))

    if not details:
        if re.search(r'Chrome Headless [0-9.]+ \([^)]+\): Executed \d+ of \d+', log):
            details.append('test runner stopped after test progress')
        elif re.search(r'INFO \[Chrome Headless [0-9.]+ \([^)]+\)\]: Connected on socket', log):
            details.append('test runner stopped after Chrome connected')
        elif 'Browser application bundle generation complete.' in log:
            details.append('test runner stopped before Chrome connected')
        elif 'Killed' in log.splitlines():
            details.append('test runner process was killed')
        else:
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
