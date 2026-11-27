#!/usr/bin/env python3
"""Build the credential-free GitHub Pages demo from the same UI source."""
from pathlib import Path
import html
import shutil

ROOT = Path(__file__).resolve().parent
DEST = ROOT / 'docs'
ASSETS = ('style.css', 'graph.css', 'selects.js', 'graph-model.js', 'graph-space.js',
          'graph.js', 'filters.js', 'app.js', 'ria.js', 'layout.js', 'date-picker.js', 'brand.svg')
TITLES = ['专注的练习','把想法写下来','重新理解学习','日常的设计','时间的形状','观察的艺术','慢慢建立习惯','提问与发现','与自己对话','信息的秩序','从问题出发','走进自然','阅读的回声','给生活留白','行动的小径','思考的纹理','看见连接','空间与记忆','城市漫步','创造的日常','有意识的选择','一页一世界','认识复杂性','记录与回望']


def build():
    DEST.mkdir(exist_ok=True)
    for name in ASSETS:
        shutil.copy2(ROOT / 'static' / name, DEST / name)
    for name in ('demo.js', 'demo.css'):
        shutil.copy2(ROOT / 'demo' / name, DEST / name)
    page = (ROOT / 'static/index.html').read_text()
    page = page.replace('href="/', 'href="./').replace('src="/', 'src="./')
    page = page.replace('<title>读书工作台 · Reading Desk</title>', '<title>读书工作台 · 互动演示</title>')
    page = page.replace('<script src="./app.js', '<link rel="stylesheet" href="./demo.css">\n  <script src="./demo.js" defer></script>\n  <script src="./app.js')
    (DEST / 'index.html').write_text(page)
    (DEST / '.nojekyll').touch()
    covers = DEST / 'covers'
    covers.mkdir(exist_ok=True)
    shades = [('#f4f2ed','#32312e'),('#333333','#f6f6f4'),('#deded8','#343632'),('#f7f7f7','#242424'),('#d4d6d4','#373d39'),('#e8e4df','#534c45')]
    for i, title in enumerate(TITLES):
        bg, ink = shades[i % len(shades)]
        rows = [title[j:j+4] for j in range(0, len(title), 4)]
        text = ''.join(f'<text x="26" y="{95+j*39}" font-size="30">{html.escape(row)}</text>' for j, row in enumerate(rows))
        svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="240" height="336" viewBox="0 0 240 336"><rect width="240" height="336" fill="{bg}"/><path d="M10 0v336" stroke="{ink}" opacity=".1"/><g fill="{ink}" font-family="Songti SC,STSong,SimSun,serif"><text x="26" y="35" font-size="9" letter-spacing="2">READING DESK / {i+1:02}</text>{text}<path d="M26 205h45m-45 7h90" stroke="{ink}" opacity=".4"/><circle cx="180" cy="245" r="35" fill="none" stroke="{ink}" opacity=".16"/><text x="26" y="292" font-size="10">阅读工坊 · 示例书籍</text><text x="26" y="310" font-size="8" opacity=".6">A FICTIONAL READING COLLECTION</text></g></svg>'''
        (covers / f'{i+1}.svg').write_text(svg)
    print(f'GitHub Pages demo: {DEST}')


if __name__ == '__main__':
    build()
