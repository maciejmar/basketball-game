import contextlib
import io
import unittest
from unittest import mock
from types import SimpleNamespace
import sys

from scripts.play_release import VERSION, publish, validate_version


class VersionPreflightTests(unittest.TestCase):
    def test_accepts_117_after_production_116(self):
        tracks = [{'track': 'production', 'releases': [{'status': 'completed', 'versionCodes': ['116']}]}]
        self.assertEqual(validate_version(tracks, 117), 116)

    def test_accepts_119_after_production_118(self):
        self.assertEqual(VERSION, 119)
        tracks = [{'track': 'production', 'releases': [{'status': 'completed', 'versionCodes': ['118']}]}]
        self.assertEqual(validate_version(tracks, VERSION), 118)

    def test_rejects_119_when_a_track_already_uses_it(self):
        tracks = [{'track': 'internal', 'releases': [{'versionCodes': ['119']}]}]
        with self.assertRaisesRegex(ValueError, '119'):
            validate_version(tracks, VERSION)

    def test_rejects_117_when_another_track_already_uses_it(self):
        tracks = [
            {'track': 'production', 'releases': [{'versionCodes': ['116']}]},
            {'track': 'internal', 'releases': [{'versionCodes': ['117']}]},
        ]
        with self.assertRaisesRegex(ValueError, '117'):
            validate_version(tracks, 117)

    def test_rejects_117_when_a_higher_code_is_in_use(self):
        tracks = [{'track': 'beta', 'releases': [{'versionCodes': ['118']}]}]
        with self.assertRaisesRegex(ValueError, '118'):
            validate_version(tracks, 117)


class PublishingTests(unittest.TestCase):
    def publisher(self, uploaded_code=119):
        api = mock.MagicMock()
        api.edits().insert().execute.side_effect = [{'id': 'upload-edit'}, {'id': 'readback-edit'}]
        api.edits().tracks().list().execute.return_value = {
            'tracks': [{'track': 'production', 'releases': [{'versionCodes': ['118']}]}]
        }
        api.edits().bundles().upload().execute.return_value = {'versionCode': uploaded_code}
        api.edits().tracks().get().execute.return_value = {
            'releases': [{'versionCodes': ['119'], 'status': 'completed'}]
        }
        return api

    def test_publishes_to_production_and_reads_back_completed_code(self):
        api = self.publisher()
        with contextlib.redirect_stdout(io.StringIO()):
            with mock.patch.dict(sys.modules, {'googleapiclient.http': SimpleNamespace(MediaFileUpload=lambda *a, **k: object())}):
                publish(api, 'signed.aab')
        api.edits().tracks().update.assert_called_once()
        self.assertEqual(api.edits().tracks().update.call_args.kwargs['track'], 'production')
        release = api.edits().tracks().update.call_args.kwargs['body']['releases'][0]
        self.assertEqual(release['versionCodes'], ['119'])
        self.assertEqual(release['name'], '119')
        self.assertIn('1 na 1', release['releaseNotes'][0]['text'])
        self.assertIn('Medium i Hard', release['releaseNotes'][0]['text'])
        self.assertIn('przechwyty', release['releaseNotes'][0]['text'])
        self.assertEqual(release['releaseNotes'][0]['language'], 'pl-PL')
        self.assertNotIn('zegar akcji', release['releaseNotes'][0]['text'].lower())
        self.assertNotIn('instrukcja gry', release['releaseNotes'][0]['text'].lower())
        api.edits().commit.assert_called_once()
        self.assertEqual(api.edits().tracks().get.call_args.kwargs['track'], 'production')

    def test_wrong_uploaded_version_does_not_commit(self):
        api = self.publisher(uploaded_code=117)
        with mock.patch.dict(sys.modules, {'googleapiclient.http': SimpleNamespace(MediaFileUpload=lambda *a, **k: object())}):
            with self.assertRaisesRegex(ValueError, '117'):
                publish(api, 'signed.aab')
        api.edits().commit.assert_not_called()
        api.edits().delete.assert_called_once()


if __name__ == '__main__':
    unittest.main()
