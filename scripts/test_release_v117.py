import json
import pathlib
import re
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
WORKFLOWS = ROOT / '.github' / 'workflows'


class Release117ConfigurationTests(unittest.TestCase):
    def test_android_release_uses_patched_capacitor_seven(self):
        lock = json.loads((ROOT / 'package-lock.json').read_text())
        installed = lock['packages']['node_modules/@capacitor/android']['version']
        core = lock['packages']['node_modules/@capacitor/core']['version']
        self.assertGreaterEqual(tuple(map(int, installed.split('.'))), (7, 6, 11))
        self.assertEqual(installed, core)

    def test_android_bundle_uses_version_117(self):
        gradle = (ROOT / 'android' / 'app' / 'build.gradle').read_text()
        self.assertRegex(gradle, r'\bversionCode\s+117\b')
        self.assertRegex(gradle, r'\bversionName\s+"117"')
        manifest = (ROOT / 'android' / 'app' / 'src' / 'main' / 'AndroidManifest.xml').read_text()
        self.assertIn('android:screenOrientation="landscape"', manifest)

    def test_signed_preflight_117_does_not_upload(self):
        workflow = (WORKFLOWS / 'play-v117-preflight.yml').read_text()
        self.assertIn("'play-preflight-v117-*'", workflow)
        self.assertIn('environment: play-release', workflow)
        self.assertIn('versionCode 117', workflow)
        self.assertIn('scripts/check_upload_cert.py', workflow)
        self.assertNotIn("sys.argv = ['play_release.py', 'publish'", workflow)

    def test_production_117_requires_signing_check_and_track_readback(self):
        workflow = (WORKFLOWS / 'play-production-v117.yml').read_text()
        self.assertIn('play-production-v117-retry-*', workflow)
        self.assertIn('environment: play-release', workflow)
        self.assertIn('versionCode 117', workflow)
        self.assertLess(workflow.index('scripts/check_upload_cert.py'), workflow.index('Publish to production and verify track readback'))
        self.assertIn("sys.argv = ['play_release.py', 'publish'", workflow)

    def test_production_117_requires_successful_signed_preflight_for_the_same_commit(self):
        workflow = (WORKFLOWS / 'play-production-v117.yml').read_text()
        self.assertIn('actions: read', workflow)
        self.assertIn('play-v117-preflight.yml/runs', workflow)
        self.assertIn("run.get('head_sha') == os.environ['GITHUB_SHA']", workflow)
        self.assertIn("run.get('conclusion') == 'success'", workflow)
        self.assertLess(workflow.index('Require successful signed preflight'),
                        workflow.index('Publish to production and verify track readback'))

    def test_audit_and_unsigned_build_target_117(self):
        audit = (WORKFLOWS / 'play-v117-track-audit.yml').read_text()
        unsigned = (WORKFLOWS / 'android-build.yml').read_text()
        self.assertIn("'play-track-audit-v117-*'", audit)
        self.assertIn('from scripts.play_release import PACKAGE, SCOPE, VERSION', audit)
        self.assertIn(r'\bversionCode\s+117\b', unsigned)
        self.assertIn('basketball-shots-117-unsigned-preflight', unsigned)

    def test_unsigned_ci_reports_game_test_failure_without_private_logs(self):
        unsigned = (WORKFLOWS / 'android-build.yml').read_text()
        self.assertIn('scripts/report_game_test_failure.py', unsigned)
        self.assertIn('karma-test.log', unsigned)

    def test_signed_workflows_require_unsigned_master_ci_instead_of_rerunning_chrome(self):
        for name in ('play-v117-preflight.yml', 'play-production-v117.yml'):
            with self.subTest(workflow=name):
                workflow = (WORKFLOWS / name).read_text()
                self.assertIn('actions: read', workflow)
                self.assertIn('python3 scripts/check_unsigned_ci.py', workflow)
                self.assertNotIn('npm test', workflow)
                self.assertLess(workflow.index('python3 scripts/check_unsigned_ci.py'),
                                workflow.index('Check Google Play' if name.endswith('preflight.yml')
                                               else 'Check Google Play version codes before build'))


if __name__ == '__main__':
    unittest.main()
