"""Reconcile static GitHub Pages HTML with the last acknowledged snapshot."""
import argparse
import hashlib
import json
import re
import time
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import HTTPRedirectHandler, Request, build_opener
from xml.etree import ElementTree as ET

HOST = 'btcquantumradar.com'
ROOT = 'https://' + HOST
KEY = '0352f1a657d7edb24b0b09b0a5a7a555'
KEY_FILE = KEY + '.txt'
LOC = '{http://www.sitemaps.org/schemas/sitemap/0.9}'
CHILD_NAMES = ('dashboard', 'quantum-threat', 'topics')
CHILD_LAYOUTS = [{ROOT + prefix + name + '.xml' for name in CHILD_NAMES}
                 for prefix in ('/sitemap-', '/sitemaps/')]


def pages(tree):
    if tree.tag != LOC + 'urlset':
        raise ValueError('Expected sitemap urlset')
    result = {}
    for item in tree.findall(LOC + 'url'):
        url = item.findtext(LOC + 'loc', '')
        # Only plain static HTML routes on this exact production origin.
        if not re.fullmatch(re.escape(ROOT) + r'/(?:[\w-]+/)*(?:[\w-]+\.html)?', url, re.ASCII):
            raise ValueError(f'Unsupported sitemap URL: {url}')
        path = url[len(ROOT) + 1:]
        result[url] = path + ('index.html' if url.endswith('/') else '')
    if not result:
        raise ValueError('Empty sitemap')
    return result


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def request(url, data=None):
    req = Request(url, data=data, headers={'Content-Type': 'application/json'} if data else {})
    with build_opener(NoRedirect()).open(req, timeout=25) as response:
        allowed = (200, 202) if data else (200,)
        if response.status not in allowed:
            raise ValueError(f'{url}: unexpected HTTP {response.status}')
        return response.read()


def sitemap_pages(read):
    tree = ET.fromstring(read('sitemap.xml'))
    if tree.tag != LOC + 'sitemapindex':
        return pages(tree)

    children = [item.findtext(LOC + 'loc', '') for item in tree.findall(LOC + 'sitemap')]
    if len(children) != len(CHILD_NAMES) or set(children) not in CHILD_LAYOUTS:
        raise ValueError('Expected exactly the dashboard, quantum-threat and topics sitemaps')
    result = {}
    for child in children:
        result.update(pages(ET.fromstring(read(child[len(ROOT) + 1:]))))
    return result


def snapshot(read):
    return {url: hashlib.sha256(read(path)).hexdigest()
            for url, path in sitemap_pages(read).items()}


def acknowledged(state):
    # Without a saved acknowledgement, confirm every page live before posting.
    return json.loads(state.read_text()) if state.exists() else {}


def local_snapshot(root):
    if (root / KEY_FILE).read_text().rstrip('\r\n') != KEY:
        raise ValueError('Local key mismatch')
    return snapshot(lambda path: (root / path).read_bytes())


def reconcile(current, previous, fetch=request):
    candidates = [url for url, digest in current.items() if previous.get(url) != digest]
    if not candidates:
        print('No changed HTML pages.')
        return
    if fetch(ROOT + '/' + KEY_FILE).rstrip(b'\r\n') != KEY.encode():
        raise ValueError('Production key mismatch')
    live = sitemap_pages(lambda path: fetch(ROOT + '/' + path))
    for url in candidates:
        if url not in live or hashlib.sha256(fetch(url)).hexdigest() != current[url]:
            raise ValueError(f'Not yet live at expected revision: {url}')
    payload = dict(host=HOST, key=KEY, keyLocation=ROOT + '/' + KEY_FILE, urlList=candidates)
    fetch('https://api.indexnow.org/indexnow', json.dumps(payload).encode())
    print('IndexNow accepted:', *candidates)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--sync', type=Path, metavar='STATE', help='enable network reconciliation (CI)')
    state = parser.parse_args().sync
    root = Path(__file__).resolve().parents[1]
    current = local_snapshot(root)
    if state is None:
        print('Local key and sitemap routes validated:', *current, sep='\n')
    else:
        previous = acknowledged(state)
        for delay in [5, 15, 45, None]:
            try:
                reconcile(current, previous)
                break
            except (ValueError, OSError, ET.ParseError) as error:
                if delay is None or isinstance(error, HTTPError) and error.code in (400, 403, 422, 429):
                    raise
                print(f'{error}; retry in {delay}s', flush=True)
                time.sleep(delay)
        state.write_text(json.dumps(current, sort_keys=True))
