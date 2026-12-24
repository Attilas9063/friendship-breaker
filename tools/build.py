# 把遊戲打包成單一 HTML：python3 tools/build.py 輸出.html
import re, sys
s = open('index.html', encoding='utf8').read()
rd = lambda p: open(p.split('?')[0], encoding='utf8').read()
s = re.sub(r'<link rel="stylesheet" href="([^"]+)">', lambda m: '<style>' + rd(m[1]) + '</style>', s)
s = re.sub(r'<script src="([^"]+)"></script>', lambda m: '<script>' + rd(m[1]).replace('</script', '<\\/script') + '</script>', s)
open(sys.argv[1], 'w', encoding='utf8').write(s)
