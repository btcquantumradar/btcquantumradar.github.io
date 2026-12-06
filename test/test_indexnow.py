import hashlib
import json
import runpy
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import Mock

ix = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'scripts/indexnow.py'))
root = ix['ROOT'] + '/'
url = root + 'zh/'
key = ix['KEY'].encode()
sitemap = f'<urlset xmlns="{ix["LOC"][1:-1]}"><url><loc>{url}</loc></url></urlset>'.encode()
digest = hashlib.sha256(b'page').hexdigest()


def sitemap_index(children):
    entries = ''.join(f'<sitemap><loc>{child}</loc></sitemap>' for child in children)
    return f'<sitemapindex xmlns="{ix["LOC"][1:-1]}">{entries}</sitemapindex>'.encode()


class IndexNowTests(unittest.TestCase):
    def test_no_change_or_deletion(self):
        fetch = Mock()
        ix['reconcile']({url: digest}, {url: digest, root: 'deleted'}, fetch)
        fetch.assert_not_called()

    def test_first_run_then_restored_state(self):
        with TemporaryDirectory() as directory:
            state = Path(directory) / 'state.json'
            current = {url: digest}
            fetch = Mock(side_effect=[key, sitemap, b'page', b''])
            ix['reconcile'](current, ix['acknowledged'](state), fetch)
            self.assertEqual(json.loads(fetch.call_args.args[1])['urlList'], [url])

            state.write_text(json.dumps(current))
            fetch.reset_mock()
            ix['reconcile'](current, ix['acknowledged'](state), fetch)
            fetch.assert_not_called()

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

    def test_indexed_local_and_flat_or_indexed_live(self):
        for prefix in ('sitemap-', 'sitemaps/'):
            children = [prefix + name + '.xml' for name in ('dashboard', 'quantum-threat', 'topics')]
            routes = [root, url, root + 'topics/example.html']
            index = sitemap_index([root + path for path in children])
            files = {'sitemap.xml': index, 'index.html': b'page', 'zh/index.html': b'page',
                     'topics/example.html': b'page', ix['KEY_FILE']: key}
            for path, route in zip(children, routes):
                files[path] = sitemap.replace(url.encode(), route.encode())
            current = ix['snapshot'](files.__getitem__)
            self.assertEqual(current, dict.fromkeys(routes, digest))
            flat = sitemap.replace(b'</urlset>', b''.join(
                f'<url><loc>{route}</loc></url>'.encode() for route in (routes[0], routes[2])
            ) + b'</urlset>')
            for live in (index, flat):
                files['sitemap.xml'] = live
                responses = {root + path: value for path, value in files.items()}
                responses.update(dict.fromkeys(routes, b'page'))
                fetch = Mock(side_effect=lambda target, data=None: responses[target] if data is None else b'')
                ix['reconcile'](current, {}, fetch)
                self.assertEqual(json.loads(fetch.call_args.args[1])['urlList'], routes)

    def test_invalid_child_never_read(self):
        for child in ('https://other.test/sitemap-topics.xml', root + 'sitemaps/../topics.xml',
                      root + 'sitemap-topics.xml?q=1', root + 'sitemap.xml'):
            read = Mock(return_value=sitemap_index([root + 'sitemap-dashboard.xml',
                                                    root + 'sitemap-quantum-threat.xml', child]))
            with self.assertRaises(ValueError):
                ix['snapshot'](read)
            read.assert_called_once_with('sitemap.xml')

    def test_reject_foreign_or_ambiguous_routes(self):
        for invalid in ('https://other.test/', root + '../a/', root + '?q=1'):
            with self.assertRaises(ValueError):
                ix['sitemap_pages'](Mock(return_value=sitemap.replace(url.encode(), invalid.encode())))
