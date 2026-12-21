"""Reject an Android App Bundle not signed by the registered Play upload key."""

import argparse
import pathlib
import re
import subprocess

EXPECTED_SHA1 = 'BA:7F:17:17:35:EA:E0:A4:27:AD:EA:87:69:DC:A5:03:FA:1C:18:F1'


def check_fingerprint(cert_output):
    match = re.search(r'(?im)^\s*SHA1:\s*([0-9A-F:]+)\s*$', cert_output)
    if not match:
        raise ValueError('No signing certificate SHA1 found in AAB')
    actual = match.group(1).upper()
    if actual != EXPECTED_SHA1:
        raise ValueError(f'AAB upload certificate {actual} does not match registered Play key {EXPECTED_SHA1}')
    return actual


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('bundle', type=pathlib.Path)
    args = parser.parse_args()
    if not args.bundle.is_file():
        parser.error('AAB file does not exist')
    result = subprocess.run(
        ['keytool', '-printcert', '-jarfile', str(args.bundle)],
        capture_output=True, text=True, check=True,
    )
    check_fingerprint(result.stdout)
    print('Signed AAB matches the registered Google Play upload certificate.')


if __name__ == '__main__':
    main()
