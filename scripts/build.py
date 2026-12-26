#!/usr/bin/env python3
"""Build the 动漫共和国 .idjplugin package (JSON idj1 form + flat ZIP form)."""
import base64
import hashlib
import json
import os
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'src')
DIST = os.path.join(ROOT, 'dist')
VERSION = '1.9.0'
DOWNLOAD_BASE = os.environ.get('DOWNLOAD_BASE', 'https://raw.githubusercontent.com/leisurelydeer/video4k-player/main/dist')
PLUGIN_ID = 'com.video4k.player'

parts = ['secrets.generated.js', 'dduo.generated.js', 'crypto.js', 'client.js', 'resolver.js', 'dduo.js', 'juliang.js', 'index.js']
code = '\n'.join(open(os.path.join(SRC, p), encoding='utf-8').read().rstrip() + '\n' for p in parts)
code = '// 动漫共和国 idj1 在线内容源 · 单文件包（无 import，联网仅走 host.http.request）\n' + code

os.makedirs(DIST, exist_ok=True)
open(os.path.join(DIST, 'main.js'), 'w', encoding='utf-8').write(code)

sha256_b64 = base64.b64encode(hashlib.sha256(code.encode('utf-8')).digest()).decode('ascii')
sha256_hex = hashlib.sha256(code.encode('utf-8')).hexdigest()

media_hosts = [
    # play CDNs (JX / m3u8 / mp4) and segment/playlist domains observed in tests
    'm3bkbfdm.hzhcbkj.cn', '*.hzhcbkj.cn',
    '*.yximgs.com', '*.xhscdn.com', '*.kechuangai.com',
    '*.wskwai.com', '*.alipayobjects.com',
    '*.akamaized.net', '*.cloudfront.net', '*.aliyuncs.com', '*.myqcloud.com',
    '*.qiniucdn.com', '*.bqcdn.com', '*.bytecdn.cn', '*.douyinvod.com',
    '*.douyinpic.com', '*.volces.com', '*.ibytedtos.com',
    # cover images currently seen in /app/video/list
    '*.meituan.net', '*.adukwai.com', '*.ecombdimg.com', '*.ykimg.com',
    '*.iqiyipic.com', '*.qpic.cn', '*.hdslb.com', '*.doubanio.com',
    '*.bgm.tv', '*.zhimg.com', '*.ibyteimg.com', '*.bgmbk.tv', '*.bcebos.com',
    '*.byteimg.com', '*.pstatp.com',
    # 多多 ZJ4K 4K HLS 源（真实 4K HEVC，实测《诛仙 最终季》3840x1608）
    '*.meilinvps.com',
    # 4K 验流/播放时 CDN 302 落点（ZJ4K 段 → cmecloud；CO4K 清单 → tyghyj、分片 → tc.qq.com/bilivideo）
    '*.cmecloud.cn', '*.tyghyj.com', '*.tc.qq.com', '*.bilivideo.com', '*.bilivideo.cn',
    # 巨量影视分类展示源（api.juliang.live）与直链 HLS/封面/分片 CDN
    'api.juliang.live', '*.juliang.live', '*.slcache.com', '*.dibgrt.com', '*.mgtv.com',
    '*.jimaoys88.com', '*.jimaoys89.com', '*.jimaoys90.com', '*.jimaoys91.com', '*.jimaoys92.com',
    '*.jimaoys93.com', '*.jimaoys94.com', '*.jimaoys95.com', '*.jimaoys96.com', '*.jimaoys97.com',
]

manifest = {
    'schema': 1,
    'id': PLUGIN_ID,
    'name': '4K 影视聚合',
    'version': VERSION,
    'author': {'name': 'Video4K'},
    'description': '4K 影视聚合：巨量影视分类展示（电影/电视剧/动漫/综艺/短剧）+ 多多 ZJ4K/CO4K 4K 自动优选 + 动漫共和国 1080P 榜单',
    'type': 'video',
    'adult': False,
    'language': ['zh'],
    'entry': 'main.js',
    'loginUrl': 'https://animerep.com/',
    'permissions': {
        'http': ['bkbfdm.cenmo.fun', 'jxbfdm.cenmo.fun', 'duoduotv.top', 'dduotv01.top'] + media_hosts,
        'media': media_hosts,
        'storage': True,
        'login': True,
    },
    'mediaHosts': media_hosts,
    'capabilities': ['home', 'category', 'search', 'detail', 'play', 'filterPanel'],
    'settings': [
        {'key': 'account', 'label': '登录邮箱或手机号（不是用户名；邮箱必须带 @）', 'type': 'text', 'default': ''},
        {'key': 'email', 'label': '登录邮箱（当 account 填的是用户名时用这里）', 'type': 'text', 'default': ''},
        {'key': 'password', 'label': '密码（仅用于登录换 X-Token）', 'type': 'text', 'default': '', 'secret': True},
        {'key': 'token', 'label': 'X-Token（优先，可替代账号密码）', 'type': 'text', 'default': '', 'secret': True},
    ],
    'integrity': {'files': {'main.js': 'sha256-' + sha256_b64}},
}

# 1) idj1 JSON package form (same layout as packages published in the iDuanJu ecosystem).
json_pkg = {'manifest': manifest, 'files': {'main.js': code}}
json_name = f'{PLUGIN_ID}-{VERSION}.idjplugin'
json_path = os.path.join(DIST, json_name)
with open(json_path, 'w', encoding='utf-8') as f:
    json.dump(json_pkg, f, ensure_ascii=False, separators=(',', ':'))
with open(os.path.join(DIST, f'{PLUGIN_ID}.idjplugin'), 'w', encoding='utf-8') as f:
    json.dump(json_pkg, f, ensure_ascii=False, separators=(',', ':'))

# 2) FBZ docs flat ZIP form: manifest.json + index.js (entry index.js, compat idj1).
zip_manifest = dict(manifest)
zip_manifest['compat'] = 'idj1'
zip_manifest['entry'] = 'index.js'
zip_manifest['author'] = {'name': 'Video4K'}
zip_manifest['integrity'] = {'files': {'index.js': 'sha256-' + sha256_b64}}
zip_dir = os.path.join(DIST, 'zip')
os.makedirs(zip_dir, exist_ok=True)
zip_path = os.path.join(zip_dir, json_name)
with zipfile.ZipFile(zip_path, 'w', zipfile.ZIP_DEFLATED) as z:
    z.writestr('manifest.json', json.dumps(zip_manifest, ensure_ascii=False, indent=2))
    z.writestr('index.js', code)
# Also keep a loose flat directory for inspection.
flat_dir = os.path.join(DIST, 'zip', 'flat')
os.makedirs(flat_dir, exist_ok=True)
open(os.path.join(flat_dir, 'manifest.json'), 'w', encoding='utf-8').write(json.dumps(zip_manifest, ensure_ascii=False, indent=2))
open(os.path.join(flat_dir, 'index.js'), 'w', encoding='utf-8').write(code)

# 3) subscription.json pointing at the ZIP package (sha256 lowercase hex).
sub = {
    'schema': 1,
    'name': '4K 影视聚合',
    'updatedAt': '2026-12-25T00:00:00Z',
    'packages': [{
        'id': PLUGIN_ID,
        'name': '4K 影视聚合',
        'version': VERSION,
        'type': 'video',
        'adult': False,
        'downloadUrl': DOWNLOAD_BASE.rstrip('/') + '/' + json_name,
        'sha256': hashlib.sha256(open(json_path, 'rb').read()).hexdigest(),
    }],
}
with open(os.path.join(DIST, 'subscription.json'), 'w', encoding='utf-8') as f:
    json.dump(sub, f, ensure_ascii=False, indent=2)

print('built', json_path, os.path.getsize(json_path))
print('built', os.path.join(DIST, f'{PLUGIN_ID}.idjplugin'))
print('built', zip_path, os.path.getsize(zip_path))
print('main.js bytes', len(code.encode('utf-8')), 'sha256', sha256_hex)
