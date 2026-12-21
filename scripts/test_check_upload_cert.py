import unittest

from scripts.check_upload_cert import check_fingerprint


EXPECTED = 'BA:7F:17:17:35:EA:E0:A4:27:AD:EA:87:69:DC:A5:03:FA:1C:18:F1'


class UploadCertificateTests(unittest.TestCase):
    def test_accepts_registered_upload_certificate(self):
        output = f'Owner: release\nCertificate fingerprints:\n         SHA1: {EXPECTED}\n'
        self.assertEqual(check_fingerprint(output), EXPECTED)

    def test_rejects_other_certificate_before_upload(self):
        output = '         SHA1: 0B:BC:73:97:93:99:18:0E:02:99:43:C6:A0:BF:16:30:8C:8A:5E:D1\n'
        with self.assertRaisesRegex(ValueError, 'does not match'):
            check_fingerprint(output)

    def test_rejects_missing_signer(self):
        with self.assertRaisesRegex(ValueError, 'No signing certificate'):
            check_fingerprint('Not a signed JAR file')


if __name__ == '__main__':
    unittest.main()
