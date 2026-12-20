import contextlib
import io
import unittest
from unittest import mock
from types import SimpleNamespace
import sys

from scripts.play_release import publish, validate_version


class VersionPreflightTests(unittest.TestCase):
    def test_accepts_116_after_production_115(self):
        tracks = [{'track': 'production', 'releases': [{'status': 'completed', 'versionCodes': ['115']}]}]
        self.assertEqual(validate_version(tracks, 116), 115)

    def test_rejects_116_when_another_track_already_uses_it(self):
        tracks = [
            {'track': 'production', 'releases': [{'versionCodes': ['115']}]},
            {'track': 'internal', 'releases': [{'versionCodes': ['116']}]},
        ]
        with self.assertRaisesRegex(ValueError, '116'):
            validate_version(tracks, 116)

    def test_rejects_116_when_a_higher_code_is_in_use(self):
        tracks = [{'track': 'beta', 'releases': [{'versionCodes': ['117']}]}]
        with self.assertRaisesRegex(ValueError, '117'):
            validate_version(tracks, 116)


class PublishingTests(unittest.TestCase):
    def publisher(self, uploaded_code=116):
        api = mock.MagicMock()
        api.edits().insert().execute.side_effect = [{'id': 'upload-edit'}, {'id': 'readback-edit'}]
        api.edits().tracks().list().execute.return_value = {
            'tracks': [{'track': 'production', 'releases': [{'versionCodes': ['115']}]}]
        }
        api.edits().bundles().upload().execute.return_value = {'versionCode': uploaded_code}
        api.edits().tracks().get().execute.return_value = {
            'releases': [{'versionCodes': ['116'], 'status': 'completed'}]
        }
        return api

    def test_publishes_to_production_and_reads_back_completed_code(self):
        api = self.publisher()
        with contextlib.redirect_stdout(io.StringIO()):
            with mock.patch.dict(sys.modules, {'googleapiclient.http': SimpleNamespace(MediaFileUpload=lambda *a, **k: object())}):
                publish(api, 'signed.aab')
        api.edits().tracks().update.assert_called_once()
        self.assertEqual(api.edits().tracks().update.call_args.kwargs['track'], 'production')
        api.edits().commit.assert_called_once()
        self.assertEqual(api.edits().tracks().get.call_args.kwargs['track'], 'production')

    def test_wrong_uploaded_version_does_not_commit(self):
        api = self.publisher(uploaded_code=115)
        with mock.patch.dict(sys.modules, {'googleapiclient.http': SimpleNamespace(MediaFileUpload=lambda *a, **k: object())}):
            with self.assertRaisesRegex(ValueError, '115'):
                publish(api, 'signed.aab')
        api.edits().commit.assert_not_called()
        api.edits().delete.assert_called_once()


if __name__ == '__main__':
    unittest.main()
