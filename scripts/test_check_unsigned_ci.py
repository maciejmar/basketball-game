import unittest
from urllib.parse import parse_qs, urlparse

from scripts.check_unsigned_ci import passed_unsigned_ci, require_unsigned_ci


REPO = 'maciejmar/basketball-game'
SHA = 'a' * 40


def run(**overrides):
    value = {
        'head_sha': SHA,
        'head_branch': 'master',
        'event': 'push',
        'conclusion': 'success',
        'path': '.github/workflows/android-build-v119.yml@refs/heads/master',
        'repository': {'full_name': REPO},
        'head_repository': {'full_name': REPO},
    }
    value.update(overrides)
    return value


class UnsignedCiGateTests(unittest.TestCase):
    def test_accepts_successful_master_push_for_exact_repo_and_sha(self):
        self.assertTrue(passed_unsigned_ci([run()], REPO, SHA))

    def test_rejects_mismatched_sha_branch_event_repo_path_or_conclusion(self):
        for overrides in (
            {'head_sha': 'b' * 40}, {'head_branch': 'play-preflight-v117-5'},
            {'event': 'workflow_dispatch'}, {'repository': {'full_name': 'other/repo'}},
            {'head_repository': {'full_name': 'other/repo'}},
            {'path': '.github/workflows/android-build.yml@refs/heads/master'},
            {'path': '.github/workflows/other.yml@refs/heads/master'},
            {'conclusion': 'failure'}, {'conclusion': None},
        ):
            with self.subTest(overrides=overrides):
                self.assertFalse(passed_unsigned_ci([run(**overrides)], REPO, SHA))

    def test_queries_only_master_push_for_exact_sha_with_actions_token(self):
        captured = {}
        class Response:
            def __enter__(self):
                return self
            def __exit__(self, *_):
                pass
            def read(self):
                return b'{"workflow_runs": []}'
        def opener(request, timeout):
            captured['url'] = request.full_url
            captured['auth'] = request.get_header('Authorization')
            captured['timeout'] = timeout
            return Response()
        self.assertFalse(require_unsigned_ci(REPO, SHA, 'test-token', opener))
        parsed = urlparse(captured['url'])
        self.assertEqual(parsed.path, '/repos/maciejmar/basketball-game/actions/workflows/android-build-v119.yml/runs')
        self.assertEqual(parse_qs(parsed.query)['head_sha'], [SHA])
        self.assertEqual(parse_qs(parsed.query)['branch'], ['master'])
        self.assertEqual(parse_qs(parsed.query)['event'], ['push'])
        self.assertEqual(captured['auth'], 'Bearer test-token')
        self.assertEqual(captured['timeout'], 20)


if __name__ == '__main__':
    unittest.main()
