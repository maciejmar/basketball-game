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
