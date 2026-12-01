#!/usr/bin/env python3
"""
Regenerate self-hosted SC-complete LXGW WenKai WOFF2 subsets for Whaley AR.

Extracts every character used in index.html and assets/js/i18n.js (plus ASCII
printable characters and common CJK punctuation) and subsets Regular + Medium
TTFs into compact WOFF2 files under assets/fonts/.

Usage:
  python scripts/subset-fonts.py [path/to/LXGWWenKai-TTF-dir]

Requires:
  pip install fonttools brotli
"""

import os
import re
import sys
from pathlib import Path
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_SRC_DIR = Path(r'E:\Applications\Fonts\lxgw LxgwWenKai main fonts-TTF')

# Medium weight (600) is used only on primary pill buttons (#start-button, .ar-primary)
MEDIUM_EXTRA_TEXT = '开始体验加载中重试重新加载戳一下鲸鲸…'


def collect_unicodes(text: str) -> list[int]:
    chars = {chr(c) for c in range(0x20, 0x7F)}
    for ch in text:
        if ord(ch) >= 0x80 and not ch.isspace() and ch != '\ufeff':
            chars.add(ch)
    chars.update('©·…—’‘“”《》「」（），。！？：；、0123456789')
    return sorted(ord(c) for c in chars)


def subset_font(src_path: Path, out_path: Path, unicodes: list[int]) -> None:
    font = TTFont(src_path)
    opts = Options()
    opts.flavor = 'woff2'
    opts.layout_features = ['kern', 'liga']
    opts.desubroutinize = False
    subsetter = Subsetter(options=opts)
    subsetter.populate(unicodes=unicodes)
    subsetter.subset(font)
    font.save(out_path)

    verify = TTFont(out_path)
    cmap = verify.getBestCmap() or {}
    missing = [chr(u) for u in unicodes if u not in cmap and u > 0x7E]
    size_kb = out_path.stat().st_size / 1024
    print(f'{out_path.name}: {size_kb:.1f} KB | glyphs={len(verify.getGlyphOrder())} | missing={missing}')
    if missing:
        raise RuntimeError(f'Missing glyphs in {out_path.name}: {missing}')


def main() -> None:
    src_dir = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_SRC_DIR
    if not src_dir.is_dir():
        raise SystemExit(f'Font directory not found: {src_dir}')

    i18n_src = (ROOT / 'assets' / 'js' / 'i18n.js').read_text(encoding='utf-8')
    html_src = (ROOT / 'index.html').read_text(encoding='utf-8')

    i18n_strings = ' '.join(re.findall(r"'([^']*)'", i18n_src))
    html_clean = re.sub(r'<!--[\s\S]*?-->', '', html_src)

    out_dir = ROOT / 'assets' / 'fonts'
    out_dir.mkdir(parents=True, exist_ok=True)

    subset_font(
        src_dir / 'LXGWWenKai-Regular.ttf',
        out_dir / 'lxgw-wenkai-regular.woff2',
        collect_unicodes(i18n_strings + html_clean),
    )
    subset_font(
        src_dir / 'LXGWWenKai-Medium.ttf',
        out_dir / 'lxgw-wenkai-medium.woff2',
        collect_unicodes(MEDIUM_EXTRA_TEXT),
    )


if __name__ == '__main__':
    main()
