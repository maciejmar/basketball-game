import unittest

from scripts.report_game_test_failure import summarize


class GameTestFailureSummaryTests(unittest.TestCase):
    def test_reports_only_allowlisted_test_names_not_assertion_values(self):
        log = ('Chrome Headless 156.0.0.0 (Linux 0.0.0) GameComponent a pursuing defender blocks at his current position FAILED\n'
               'Expected secret-value-123 to equal something else.\n'
               'ERROR token=secret-value-123\n'
               'Chrome Headless 156.0.0.0 (Linux 0.0.0) GameComponent secret-value-123 FAILED\n')
        name = 'GameComponent a pursuing defender blocks at his current position'
        lines = summarize(log, {name})
        self.assertIn('::error::Game tests failed: ' + name, lines)
        self.assertNotIn('secret-value-123', '\n'.join(lines))
        self.assertTrue(all(line.startswith('::error::Game tests failed:') for line in lines))

    def test_reports_a_browser_disconnect_without_echoing_log_content(self):
        lines = summarize('Chrome Headless 156.0.0.0 (Linux 0.0.0): Executed 1 of 40 DISCONNECTED\n'
                          'Expected Disconnected: private-value', set())
        self.assertIn('::error::Game tests failed: Chrome disconnected', lines)
        self.assertNotIn('private-value', '\n'.join(lines))

    def test_reports_a_disconnect_with_failure_count_without_echoing_assertions(self):
        log = ('Chrome Headless 156.0.0.0 (Linux 0.0.0): Executed 21 of 62 (1 FAILED) DISCONNECTED\n'
               'Expected secret-value-123 to equal something else.\n')
        self.assertIn('::error::Game tests failed: Chrome disconnected', summarize(log, set()))
        self.assertNotIn('secret-value-123', '\n'.join(summarize(log, set())))

    def test_reports_a_failed_count_when_test_name_cannot_be_allowlisted(self):
        log = ('Chrome Headless 156.0.0.0 (Linux 0.0.0) a test with private-value FAILED\n'
               'Chrome Headless 156.0.0.0 (Linux 0.0.0): Executed 62 of 62 (1 FAILED)\n')
        self.assertIn('::error::Game tests failed: test assertions failed', summarize(log, set()))
        self.assertNotIn('private-value', '\n'.join(summarize(log, set())))

    def test_reports_test_runner_setup_errors_without_echoing_module_paths(self):
        lines = summarize('Error: Cannot find module /secret/path\n', set())
        self.assertIn('::error::Game tests failed: test runner setup failed', lines)
        self.assertNotIn('/secret/path', '\n'.join(lines))

    def test_classifies_a_chrome_launch_failure_without_echoing_private_details(self):
        log = '23 12 2026 06:53:51.201:ERROR [launcher]: Cannot start Chrome\nprivate-value\n'
        self.assertIn('::error::Game tests failed: Chrome failed to launch', summarize(log, set()))
        self.assertNotIn('private-value', '\n'.join(summarize(log, set())))

    def test_classifies_a_failure_after_test_execution_started(self):
        log = ('INFO [Chrome Headless 156.0.0.0 (Linux 0.0.0)]: Connected on socket private-value\n'
               'Chrome Headless 156.0.0.0 (Linux 0.0.0): Executed 12 of 62 SUCCESS\n')
        self.assertIn('::error::Game tests failed: test runner stopped after test progress',
                      summarize(log, set()))
        self.assertNotIn('private-value', '\n'.join(summarize(log, set())))

    def test_classifies_a_failure_after_bundle_generation_before_chrome_connects(self):
        log = ('Browser application bundle generation complete.\n'
               'INFO [launcher]: Starting browser ChromeHeadless\nprivate-value\n')
        self.assertIn('::error::Game tests failed: test runner stopped before Chrome connected',
                      summarize(log, set()))
        self.assertNotIn('private-value', '\n'.join(summarize(log, set())))

    def test_rejects_control_characters_in_allowlisted_test_names(self):
        name = 'GameComponent malicious\x1b[31m name'
        log = 'Chrome Headless 156.0.0.0 (Linux 0.0.0) ' + name + ' FAILED'
        self.assertEqual(summarize(log, {name}),
                         ['::error::Game tests failed: no safe diagnostic available'])

    def test_does_not_match_an_allowlisted_suffix_of_another_test_name(self):
        log = 'Chrome Headless 156.0.0.0 (Linux 0.0.0) GameComponent extra shot FAILED'
        self.assertEqual(summarize(log, {'GameComponent shot', 'GameComponent extra shot'}),
                         ['::error::Game tests failed: GameComponent extra shot'])

    def test_assertion_text_cannot_fake_a_disconnect_or_compilation_error(self):
        log = 'Expected disconnect and TS1234 to be false'
        self.assertEqual(summarize(log, set()),
                         ['::error::Game tests failed: no safe diagnostic available'])

    def test_empty_log_has_a_safe_fallback(self):
        self.assertEqual(summarize('', set()),
                         ['::error::Game tests failed: no safe diagnostic available'])


if __name__ == '__main__':
    unittest.main()
