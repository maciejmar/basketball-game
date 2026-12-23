"""Publish the signed version 118 AAB to Google Play production.

Usage: python3 scripts/play_release.py preflight|publish [path/to/app-release.aab]
Credentials are read from PLAY_SERVICE_ACCOUNT_JSON, never from argv.
"""

import argparse
import json
import os
import pathlib
import sys

PACKAGE = 'com.basketballshots.app'
VERSION = 118
SCOPE = 'https://www.googleapis.com/auth/androidpublisher'


def validate_version(tracks, target):
    """Reject an already-used code on any track, not just production."""
    codes = [int(code) for track in tracks for release in track.get('releases', [])
             for code in release.get('versionCodes', [])]
    highest = max(codes, default=0)
    if highest >= target:
        raise ValueError(f'versionCode {target} cannot follow existing {highest}')
    return highest


def inventory(api):
    edit = api.edits().insert(packageName=PACKAGE, body={}).execute()
    edit_id = edit['id']
    try:
        tracks = api.edits().tracks().list(packageName=PACKAGE, editId=edit_id).execute().get('tracks', [])
        previous = validate_version(tracks, VERSION)
        print(f'Play preflight: highest active track versionCode {previous}; target {VERSION} is unused')
        return tracks
    finally:
        api.edits().delete(packageName=PACKAGE, editId=edit_id).execute()


def publish(api, bundle):
    from googleapiclient.http import MediaFileUpload

    print('::notice::Play publish phase: create edit', flush=True)
    edit = api.edits().insert(packageName=PACKAGE, body={}).execute()
    edit_id = edit['id']
    committed = False
    try:
        tracks = api.edits().tracks().list(packageName=PACKAGE, editId=edit_id).execute().get('tracks', [])
        validate_version(tracks, VERSION)
        print('::notice::Play publish phase: upload bundle', flush=True)
        uploaded = api.edits().bundles().upload(
            packageName=PACKAGE, editId=edit_id,
            media_body=MediaFileUpload(str(bundle), mimetype='application/octet-stream', resumable=True),
        ).execute()
        if int(uploaded['versionCode']) != VERSION:
            raise ValueError(f'Uploaded bundle has versionCode {uploaded["versionCode"]}, expected {VERSION}')
        print('::notice::Play publish phase: update production track', flush=True)
        api.edits().tracks().update(
            packageName=PACKAGE, editId=edit_id, track='production',
            body={'track': 'production', 'releases': [{
                'name': '118', 'versionCodes': [str(VERSION)], 'status': 'completed',
                'releaseNotes': [{'language': 'pl-PL', 'text': 'Nowe dźwięki i animacja siatki po trafieniu, bieg zawodnika, przechwyty obrońcy oraz serie czystych trafień.'}],
            }]},
        ).execute()
        print('::notice::Play publish phase: commit edit', flush=True)
        api.edits().commit(packageName=PACKAGE, editId=edit_id).execute()
        committed = True
    finally:
        if not committed:
            api.edits().delete(packageName=PACKAGE, editId=edit_id).execute()

    print('::notice::Play publish phase: read back production track', flush=True)
    check = api.edits().insert(packageName=PACKAGE, body={}).execute()
    check_id = check['id']
    try:
        track = api.edits().tracks().get(packageName=PACKAGE, editId=check_id, track='production').execute()
        if not any(str(VERSION) in release.get('versionCodes', []) and release.get('status') == 'completed'
                   for release in track.get('releases', [])):
            raise RuntimeError(f'Production track does not show completed versionCode {VERSION}')
        print(f'Production track readback: completed versionCode {VERSION}')
    finally:
        api.edits().delete(packageName=PACKAGE, editId=check_id).execute()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=('preflight', 'publish'))
    parser.add_argument('bundle', nargs='?', type=pathlib.Path)
    args = parser.parse_args()
    if args.action == 'publish' and (not args.bundle or not args.bundle.is_file()):
        parser.error('publish needs an existing signed AAB path')
    from google.oauth2 import service_account
    from googleapiclient.discovery import build

    credentials = service_account.Credentials.from_service_account_info(
        json.loads(os.environ['PLAY_SERVICE_ACCOUNT_JSON']), scopes=[SCOPE],
    )
    api = build('androidpublisher', 'v3', credentials=credentials, cache_discovery=False)
    if args.action == 'preflight':
        inventory(api)
    else:
        publish(api, args.bundle)


if __name__ == '__main__':
    try:
        main()
    except (ValueError, RuntimeError) as error:
        print(f'Play release blocked: {error}', file=sys.stderr)
        sys.exit(1)
