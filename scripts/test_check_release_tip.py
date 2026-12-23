import io
import json
import unittest
from unittest import mock

from scripts.check_release_tip import master_tip_matches, require_current_master

REPO = 'maciejmar/basketball-game'
SHA = 'a' * 40


class MasterTipGateTests(unittest.TestCase):
    def test_accepts_exact_master_commit_only(self):
        self.assertTrue(master_tip_matches({'object': {'type': 'commit', 'sha': SHA}}, SHA))
        for response in ({'object': {'type': 'commit', 'sha': 'b' * 40}},
                         {'object': {'type': 'tag', 'sha': SHA}},
                         {'object': {'sha': SHA}}, {}, []):
            with self.subTest(response=response):
                self.assertFalse(master_tip_matches(response, SHA))

    def test_queries_master_ref_with_token_without_printing_it(self):
        captured = {}

        class Response(io.BytesIO):
            def __enter__(self):
                return self
            def __exit__(self, *_):
                self.close()

        def opener(request, timeout):
            captured['url'] = request.full_url
            captured['auth'] = request.get_header('Authorization')
            captured['timeout'] = timeout
            return Response(json.dumps({'object': {'type': 'commit', 'sha': SHA}}).encode())

        self.assertTrue(require_current_master(REPO, SHA, 'test-token', opener))
        self.assertEqual(captured['url'],
                         'https://api.github.com/repos/maciejmar/basketball-game/git/ref/heads/master')
        self.assertEqual(captured['auth'], 'Bearer test-token')
        self.assertEqual(captured['timeout'], 20)

    def test_rejects_other_repository_and_bad_sha(self):
        opener = mock.Mock()
        for repo, sha in (('other/repo', SHA), (REPO, 'not-a-commit')):
            with self.subTest(repo=repo, sha=sha):
                self.assertFalse(require_current_master(repo, sha, 'test-token', opener))
        opener.assert_not_called()


if __name__ == '__main__':
    unittest.main()
