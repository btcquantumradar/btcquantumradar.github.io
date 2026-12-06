import hashlib
import json
import runpy
import unittest
from pathlib import Path
from unittest.mock import Mock

ix = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'scripts/indexnow.py'))
root = ix['ROOT'] + '/'
url = root + 'zh/'
key = ix['KEY'].encode()
sitemap = f'<urlset xmlns="{ix["LOC"][1:-1]}"><url><loc>{url}</loc></url></urlset>'.encode()
digest = hashlib.sha256(b'page').hexdigest()


class IndexNowTests(unittest.TestCase):
    def test_no_change_or_deletion(self):
        fetch = Mock()
        ix['reconcile']({url: digest}, {url: digest, root: 'deleted'}, fetch)
        fetch.assert_not_called()

    def test_bootstrap_notifies_changed_pages_only_after_live_confirmation(self):
        previous = ix['bootstrap'](Path(__file__).resolve().parents[1])
        self.assertEqual(len(previous), 7)
        xml = ('<urlset xmlns="' + ix['LOC'][1:-1] + '">' + ''.join(
            f'<url><loc>{u}</loc></url>' for u in previous) + '</urlset>').encode()
        fetch = Mock(side_effect=[key, xml, *([b'page'] * 7), b''])
        ix['reconcile'](dict.fromkeys(previous, digest), previous, fetch)
        self.assertEqual(set(json.loads(fetch.call_args.args[1])['urlList']), set(previous))

    def test_only_changed_url_submitted(self):
        fetch = Mock(side_effect=[key, sitemap, b'page', b''])
        ix['reconcile']({url: digest, root: digest}, {root: digest}, fetch)
        endpoint, data = fetch.call_args.args
        self.assertEqual(endpoint, 'https://api.indexnow.org/indexnow')
        self.assertEqual(json.loads(data)['urlList'], [url])

    def test_deployment_mismatches_never_post(self):
        for answers in ([b'wrong key'], [key, sitemap, b'old HTML'],
                        [key, sitemap.replace(url.encode(), root.encode())]):
            fetch = Mock(side_effect=answers)
            with self.assertRaises(ValueError):
                ix['reconcile']({url: digest}, {}, fetch)
            self.assertTrue(all(len(call.args) == 1 for call in fetch.call_args_list))

    def test_reject_foreign_or_ambiguous_routes(self):
        for invalid in ('https://other.test/', root + '../a/', root + '?q=1'):
            with self.assertRaises(ValueError):
                ix['pages'](sitemap.replace(url.encode(), invalid.encode()))
