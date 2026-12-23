"""Require a release tag to point at the current master commit before signing or publishing."""

import json
import os
import re
import sys
from urllib.request import Request, urlopen

REPOSITORY = 'maciejmar/basketball-game'


def master_tip_matches(response, sha):
    return (isinstance(response, dict)
            and isinstance(response.get('object'), dict)
            and response['object'].get('type') == 'commit'
            and response['object'].get('sha') == sha)


def require_current_master(repo, sha, token, opener=urlopen):
    if repo != REPOSITORY or not re.fullmatch(r'[0-9a-f]{40}', sha):
        return False
    request = Request(
        f'https://api.github.com/repos/{repo}/git/ref/heads/master',
        headers={'Accept': 'application/vnd.github+json',
                 'Authorization': 'Bearer ' + token},
    )
    with opener(request, timeout=20) as response:
        master = json.load(response)
    return master_tip_matches(master, sha)


def main():
    try:
        current = require_current_master(os.environ['GITHUB_REPOSITORY'],
                                         os.environ['GITHUB_SHA'], os.environ['GITHUB_TOKEN'])
    except Exception:
        print('::error::Cannot verify the current master commit.', file=sys.stderr)
        return 1
    if not current:
        print('::error::Refusing release: tag is not the current master commit.', file=sys.stderr)
        return 1
    print('Release commit is the current master tip.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
