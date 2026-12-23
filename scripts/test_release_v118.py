import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
WORKFLOWS = ROOT / '.github' / 'workflows'


class Release118ConfigurationTests(unittest.TestCase):
    def test_archived_workflows_target_118_not_current_gradle(self):
        for name in ('play-v118-preflight.yml', 'play-production-v118.yml'):
            workflow = (WORKFLOWS / name).read_text()
            with self.subTest(workflow=name):
                self.assertIn('versionCode 118', workflow)
        unsigned = (WORKFLOWS / 'android-build.yml').read_text()
        self.assertIn(r'\bversionCode\s+118\b', unsigned)
        self.assertIn('workflow_dispatch:', unsigned)
        self.assertNotIn('branches: [master]', unsigned)

    def test_unsigned_ci_builds_118_and_keeps_game_test_gate(self):
        workflow = (WORKFLOWS / 'android-build.yml').read_text()
        self.assertIn(r'\bversionCode\s+118\b', workflow)
        self.assertIn('basketball-shots-118-unsigned-preflight', workflow)
        self.assertIn('scripts/report_game_test_failure.py', workflow)
        self.assertNotIn('--single-process', workflow)
        self.assertIn('--karma-config=karma.release.conf.cjs', workflow)
        self.assertIn('random: false', (ROOT / 'karma.release.conf.cjs').read_text())
        self.assertLess(workflow.index('Run game tests in headless Chrome'), workflow.index('Build unsigned AAB'))

    def test_preflight_is_signed_no_upload_and_gated_on_unsigned_same_sha(self):
        workflow = (WORKFLOWS / 'play-v118-preflight.yml').read_text()
        self.assertIn("'play-preflight-v118-*'", workflow)
        self.assertIn('environment: play-release', workflow)
        self.assertIn('versionCode 118', workflow)
        self.assertIn('python3 scripts/check_unsigned_ci.py', workflow)
        self.assertIn('python3 scripts/check_release_tip.py', workflow)
        self.assertIn('scripts/check_upload_cert.py', workflow)
        self.assertIn('jarsigner -verify', workflow)
        self.assertNotIn("sys.argv = ['play_release.py', 'publish'", workflow)
        self.assertNotIn('npm test', workflow)
        self.assertLess(workflow.index('check_unsigned_ci.py'), workflow.index('Check Google Play access'))

    def test_production_requires_same_sha_preflight_and_signed_cert_then_readback(self):
        workflow = (WORKFLOWS / 'play-production-v118.yml').read_text()
        self.assertIn('play-production-v118-retry-*', workflow)
        self.assertIn('environment: play-release', workflow)
        self.assertIn('actions: read', workflow)
        self.assertIn('python3 scripts/check_unsigned_ci.py', workflow)
        self.assertEqual(workflow.count('python3 scripts/check_release_tip.py'), 2)
        self.assertIn('play-v118-preflight.yml/runs', workflow)
        self.assertIn("run.get('head_sha') == os.environ['GITHUB_SHA']", workflow)
        self.assertIn("run.get('conclusion') == 'success'", workflow)
        self.assertIn("run.get('head_repository', {}).get('full_name') == repo", workflow)
        self.assertIn("run.get('path', '').split('@', 1)[0] == '.github/workflows/play-v118-preflight.yml'", workflow)
        self.assertIn('versionCode 118', workflow)
        self.assertIn('scripts/check_upload_cert.py', workflow)
        self.assertIn("sys.argv = ['play_release.py', 'publish'", workflow)
        self.assertIn('Publish to production and verify track readback', workflow)
        self.assertNotIn('npm test', workflow)
        self.assertLess(workflow.index('check_upload_cert.py'), workflow.index('Publish to production and verify track readback'))
        self.assertLess(workflow.rindex('check_release_tip.py'), workflow.index('Publish to production and verify track readback'))

    def test_track_audit_targets_current_version_without_upload(self):
        workflow = (WORKFLOWS / 'play-v118-track-audit.yml').read_text()
        self.assertIn("'play-track-audit-v118-*'", workflow)
        self.assertIn('from scripts.play_release import PACKAGE, SCOPE, VERSION', workflow)
        self.assertIn('environment: play-release', workflow)
        self.assertIn("release.get('status', 'unknown')", workflow)
        self.assertIn("if ('production', 'completed') not in matches:", workflow)
        self.assertNotIn('bundles().upload', workflow)

    def test_signed_and_unsigned_bundles_check_new_gameplay_assets(self):
        expected = ('net-swish.wav', 'mock-basket-static.png', 'mock-net-sway.png',
                    'player_run_0.png', 'player_run_1.png')
        for name in ('android-build.yml', 'play-v118-preflight.yml', 'play-production-v118.yml'):
            workflow = (WORKFLOWS / name).read_text()
            for asset in expected:
                with self.subTest(workflow=name, asset=asset):
                    self.assertIn(f'base/assets/public/assets/{asset}', workflow)


if __name__ == '__main__':
    unittest.main()
