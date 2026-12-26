# 4K 影视聚合 · idj1 在线内容源插件（FBZ）

[![version](https://img.shields.io/badge/version-1.9.0-blue)](https://github.com/leisurelydeer/video4k-player)
[![license](https://img.shields.io/badge/license-MIT-green)](LICENSE)

面向 **FBZ 在线内容源（idj1 / iDuanJu 兼容）** 的视频插件：**展示页（首页/分类/筛选/搜索）改用巨量影视 MacCMS 的真实分类树**（电影/电视剧/动漫/综艺/短剧/体育赛事/AI制作），播放优先接入 **多多影视 ZJ4K / CO4K 真 4K**；动漫共和国保留为榜单与 1080P 兜底线路。

> 非官方项目，与动漫共和国、多多影视、巨量影视均无关联。仅供个人学习、技术研究与自托管使用；请遵守所在地法律法规及内容服务条款。

## 功能

- 首页展示：**巨量影视真实分类树**（电影 / 电视剧 / 动漫 / 综艺 / 短剧 / 体育赛事 / AI制作）排在前面，热播榜 / 新剧榜 / 高分榜排在后面；FBZ「猜你想看」优先取巨量分类内容
- 分类浏览、多维筛选：**频道（7 个一级分类）+ 类型/地区（63 个子分类，如动作片/内地剧/日本动漫/大陆综艺/短剧题材）+ 年份（2026–2015）+ 排序**；失败时回退动漫共和国频道/地区/年份
- 搜索：先搜巨量影视，无结果再回退动漫共和国
- 详情：巨量条目 = 多多 4K 自动优选 + 巨量 HLS 直链；动漫共和国条目 = 多多 4K + 原站 1080P
- 播放：多多 4K 自动优选线路 + 1080P 兜底
- 账号登录：邮箱 / 手机号 + 密码换取 `X-Token`（VIP 信息可读取；不影响 1080P 播放）
- 4K 自动优选：
  - **ZJ4K**（多多自建 4K）：主选，覆盖完整、稳定性最好，实测《诛仙 最终季》`HEVC 3840×1608`
  - **CO4K**（多多 App 接口）：备选，部分剧集可用；ZJ4K 不可用时自动回落
  - 4K 线路排在详情页第一位；播放时按 ZJ4K → CO4K 顺序解码 + 验流（清单 `#EXTM3U` + 首分片），选第一个可播流
  - 都不可用时仍可切换原站 1080P 线路，不会伪造清晰度

## 安装

### 方式一：FBZ 后台上传（推荐）

1. 下载 Release 或 `dist/zip/com.video4k.player-1.9.0.idjplugin`
2. FBZ 管理后台 → 插件平台 → 上传并导入（协议选 `idj1`）
3. 审核启用后，在「在线内容源」中即可看到 **4K 影视聚合**

> 包 manifest 的 `author` 必须是对象 `{ "name": "..." }`；版本号变化需同步提升 `manifest.version`。

### 方式二：订阅源

`dist/subscription.json` 是订阅清单模板。把 `downloadUrl` 替换为你的 GitHub Release / Pages 地址，并重新计算 `sha256` 后放到可访问的 HTTPS 地址，再在 FBZ 后台添加订阅源。

## 配置

FBZ 内容源设置页：

| 设置项 | 说明 |
| --- | --- |
| `account` | 登录邮箱或手机号（**不是用户名**；邮箱必须带 `@`） |
| `email` | 当 `account` 填的是用户名时，可在这里单独填登录邮箱 |
| `password` | 登录密码（只用于换取 `X-Token`） |
| `token` | 可直接粘贴 `X-Token`，优先级高于账号密码 |

说明：

- 登录是可选的；匿名也能浏览、搜索、播放原站 1080P 线路。
- FBZ 页面上的 `authState=anonymous` 是 FBZ 自身的 OAuth 状态；本插件使用内部 `X-Token`，不代表没有登录。
- 4K 线路需要浏览器/播放器支持 **HEVC (H.265)**；Chrome 等不支持 HEVC 的浏览器可能提示「当前浏览器无法播放这种格式」，此时切回「国语 / 1080P」线路即可。
- 4K 线路依赖第三方站点，若上游变更签名/接口，ZJ4K/CO4K 会失败并提示，可切回原站 1080P。

## 展示页分类来源（巨量影视）

- 首页 `home()` 只请求一次 `https://api.juliang.live/api/provide/vod?ac=list`：同时返回 72 个分类与首页 20 条列表，避免 5 秒沙箱超时。
- 只取 `type_pid=0` 的一级分类作为首页标签；`jl_<type_id>` 即分类引用。
- `vod_id` 是 18 位雪花号（> 2^53），解析 JSON 前必须把 `"vod_id":<数字>` 转成字符串，否则精度丢失导致详情查不到。
- 巨量播放地址在 `jlm3u8` 线路中，HLS 直链（`*.jimaoys88-97.com`，分片 `*.dibgrt.com`），可直接播放；封面在 `*.slcache.com`。


## 多来源合并展示（同一详情内选来源）

FBZ 会按**同名标题**聚合同一插件下的条目来生成“切换季”。如果把动漫共和国和巨量做成两个独立条目，就会出现“明明只有一季却弹出切换季”。

本项目从 v1.8.x 起把来源合并进**同一个条目的线路（lines）**里：

- **动漫共和国（源A）**：走原站 JX 解析的 1080P 线路（剧集 id 为 `a1.*`，播放仍走 `/app/video/play`）。
- **多多 4K · 自动优选（ZJ4K+CO4K）**：4K 优先线路（若多多有该片）。
- **巨量 直链（源B）**：巨量 HLS 直链线路（剧集 id 为 `jl.*`）。

因此：
- 列表、搜索、榜单只展示**一个**合并条目，`/seasons` 只返回自己，**不再出现假的“切换季”**；
- 在详情页通过**切换线路 / 资源来源**即可在动漫共和国与巨量之间自由切换；
- 对旧动漫共和国纯数字 id 入口（`detail({id:'196552'})`）也会同时附带“巨量 直链（源B）”线路；
- 动漫共和国搜索对空格敏感（如“诛仙 最终季”），匹配同名条目时会自动尝试加空格与首两字回退。

## 4K 线路原理（简述）

1. 多多 App 搜索 `/api.php/app/search/index`、详情 `/api.php/app/vod/get_detail`：
   - App 签名头（`x-aid` / `x-nonc` / `x-sign` 等，SHA-256）
   - 响应 AES-128-GCM 加密，`mcg821-a` 头给出密钥序号（0–29）
2. ZJ4K：取 `zijian_*` token → POST `/api.php/web/decode/url`（手写 protobuf + SHA-256 签名）→ HLS 直链
3. CO4K：取 `CO4K` token → GET `/api.php/app/decode/url/` → HLS 直链
4. 播放前验流：清单必须包含 `#EXTM3U`，首分片 Range 1KB 非空；支持 CDN 302 重定向
5. 全部在 QuickJS 沙箱内纯 JS 实现（SHA-256 / AES-128-GCM / protobuf / 二进制 base64 收发），不依赖 Node 或宿主 crypto

## 项目结构

```text
.
├── src/
│   ├── secrets.generated.js   # 动漫共和国协议常量 / RSA 私钥 CRT 分量
│   ├── dduo.generated.js      # 多多 App 签名 / AES-GCM 密钥 / 解码常量
│   ├── crypto.js              # MD5 / AES-CBC / AES-GCM / SHA-256 / RSA
│   ├── client.js              # 动漫共和国 /app API + 登录 + X-Token
│   ├── resolver.js            # JX 播放解析（Lua 逻辑复刻）
│   ├── dduo.js                # ZJ4K / CO4K 4K 自动优选
│   ├── juliang.js             # 巨量影视分类展示源（MacCMS JSON）
│   └── index.js               # idj1 插件入口：home/category/filterPanel/search/detail/play
├── scripts/
│   ├── build.py               # 生成 JSON / ZIP 两种 idjplugin + subscription.json
│   └── test*.mjs              # Node 模拟宿主 E2E 测试（需联网）
├── dist/                      # 构建产物（当前版本 + zip）
├── .github/workflows/ci.yml   # CI：构建 + 语法检查
├── CHANGELOG.md
├── NOTICE.md                  # 上游项目与协议参考声明
└── LICENSE                    # MIT
```

## 构建

要求：Python 3.9+、Node.js 20+（测试用）。

```bash
python3 scripts/build.py
# 产物：
#   dist/com.video4k.player-<version>.idjplugin        （JSON idj1 包）
#   dist/zip/com.video4k.player-<version>.idjplugin    （FBZ 接受的 flat ZIP 包）
#   dist/main.js
#   dist/subscription.json
```

## 测试

```bash
node --check dist/main.js
node scripts/test.mjs        # 全链路（联网，访问动漫共和国接口）
node scripts/test_play.mjs   # 播放解析 + m3u8 实取
```

FBZ 实机验证（2026-12-26，v1.8.1 g19）：
- 展示页源标签 `4K 影视聚合`，首页标签顺序：电影/电视剧/动漫/综艺/短剧/体育赛事/AI制作 + 热播榜/新剧榜/高分榜；首页 sections 为 电影/电视剧/动漫/综艺（因此「猜你想看」优先来自巨量分类）。
- 巨量条目《萤火虫的出嫁》详情返回 `巨量 直链`（12 集），播放 `HLS · 直链` 返回 200（`hls_header_relay`），manifest 与首分片均通过 FBZ 中继实取。
- 巨量条目《诛仙最终季》详情返回 `多多 4K · 自动优选（ZJ4K+CO4K）` 第一线路 + `巨量 直链` 第二线路；4K 播放返回 200。
- 动漫共和国旧条目仍可播放：`多多 4K` + `国语 1080P`。

## 权限与网络

- 出站仅 `host.http.request`，域名全部列入 `manifest.permissions.http`
- 媒体域名列入 `permissions.media` / `mediaHosts`
- 不包含文件系统、eval、动态代码执行；不采集用户数据
- 账号和密码仅保存在 FBZ 该内容源设置与插件 `host.storage`，不会发送到项目作者。

## 免责声明

本项目不托管、不生产任何视频内容，仅做协议适配与播放地址解析。所有内容版权归原权利人所有。请勿用于商业分发或违法用途；因使用本项目产生的任何后果由使用者自行承担。

## 致谢

- [kun-5201/animerep-ios](https://github.com/kun-5201/animerep-ios)：动漫共和国 `/app` 协议、JX 解析及 `DduoSource` / `QualitySources` 4K 画质梯子参考
- [jiujiu532/JoveDM](https://github.com/jiujiu532/JoveDM)：登录 `enum` 字段与 PC 协议参考
- [my-name-is-alan/idj-plugins](https://github.com/my-name-is-alan/idj-plugins)：idj1 插件格式示例
- 动漫共和国、多多影视及其用户

详见 [NOTICE.md](NOTICE.md)。

## 详情页加载速度与缓存

- 首次打开详情需实时聚合多源：巨量详情、多多 ZJ4K/CO4K 搜索与详情、动漫共和国同名匹配与清晰度探测，冷加载约 **2.5–3.5 秒**（视上游响应波动）。
- 优化措施（v1.8.5）：多多搜索/候选结果缓存 6 小时（只缓存 token，不缓存会过期的播放直链）；候选详情数从 3 个精简到 2 个；动漫共和国多组搜索词并发请求；巨量 4K 与源A查询并行编排。
- 命中 FBZ 目录缓存或插件 `host.storage` 详情缓存时约 **5–10 ms** 返回。
