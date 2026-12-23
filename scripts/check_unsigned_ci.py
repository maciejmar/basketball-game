"""Require a successful unsigned master CI run before signing a Play release."""

import json
import os
import sys
from urllib.parse import urlencode
from urllib.request import Request, urlopen

UNSIGNED_WORKFLOW = 'android-build-v119.yml'


def passed_unsigned_ci(runs, repo, sha):
    return any(
        run.get('head_sha') == sha
        and run.get('head_branch') == 'master'
        and run.get('event') == 'push'
        and run.get('conclusion') == 'success'
        and run.get('path', '').split('@', 1)[0] == f'.github/workflows/{UNSIGNED_WORKFLOW}'
        and run.get('repository', {}).get('full_name') == repo
        and run.get('head_repository', {}).get('full_name') == repo
        for run in runs
    )


def require_unsigned_ci(repo, sha, token, opener=urlopen):
    query = urlencode({'head_sha': sha, 'branch': 'master', 'event': 'push', 'per_page': 100})
    url = f'https://api.github.com/repos/{repo}/actions/workflows/{UNSIGNED_WORKFLOW}/runs?{query}'
    request = Request(url, headers={
        'Accept': 'application/vnd.github+json',
        'Authorization': 'Bearer ' + token,
    })
    with opener(request, timeout=20) as response:
        runs = json.load(response).get('workflow_runs', [])
    return passed_unsigned_ci(runs, repo, sha)


def main():
    try:
        passed = require_unsigned_ci(os.environ['GITHUB_REPOSITORY'],
                                     os.environ['GITHUB_SHA'], os.environ['GITHUB_TOKEN'])
    except Exception:
        print('::error::Cannot verify unsigned CI for this release commit.', file=sys.stderr)
        return 1
    if not passed:
        print('::error::Refusing to sign: no successful unsigned master CI for this exact commit.',
              file=sys.stderr)
        return 1
    print('Unsigned master CI succeeded for this exact release commit.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
