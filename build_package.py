#!/usr/bin/env python3
"""Export source only; account data lives outside the source directory."""
import argparse
import hashlib
import json
from pathlib import Path
import zipfile

ROOT = Path(__file__).resolve().parent
ROOT_FILES = ('README.md', '.gitignore', 'server.py', 'install_service.py',
              'build_package.py', 'build_demo.py', '打开读书工作台.command')
STATIC_FILES = ('index.html', 'style.css', 'app.js', 'selects.js', 'graph.css',
                'graph-model.js', 'graph-space.js', 'graph.js', 'ria.js',
                'filters.js', 'date-picker.js', 'layout.js', 'brand.svg')
TEST_FILES = ('test_sync.py', 'test_graph.cjs', 'test_graph_space.cjs', 'test_filters.cjs', 'test_demo.cjs')

def build(destination):
    names = [*ROOT_FILES, *('static/' + f for f in STATIC_FILES), *('tests/' + f for f in TEST_FILES),
             'demo/demo.js', 'demo/demo.css',
             *(str(p.relative_to(ROOT)) for p in sorted((ROOT / 'docs/screenshots').glob('*.jpg')))]
    manifest = {'format': 1, 'files': {}}
    destination = Path(destination).resolve()
    destination.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(destination, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for name in names:
            path = ROOT / name
            data = path.read_bytes()
            manifest['files'][name] = {'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest()}
            archive.write(path, 'ReadingDesk/' + name)
        archive.writestr('ReadingDesk/CODE_MANIFEST.json', json.dumps(manifest, indent=2, ensure_ascii=False))
    with zipfile.ZipFile(destination) as archive:
        assert archive.testzip() is None
        for name, entry in manifest['files'].items():
            assert hashlib.sha256(archive.read('ReadingDesk/' + name)).hexdigest() == entry['sha256']
    print(str(destination))
    print('%s source files; %s bytes' % (len(names), destination.stat().st_size))

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', default=str(ROOT.parent / 'output/ReadingDesk-code-2026-11-26.zip'))
    build(parser.parse_args().output)
