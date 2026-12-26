# NOTICE / 上游参考与归属声明

本项目是独立的第三方协议适配实现，与动漫共和国（animerep.com）、多多影视（duoduotv.top）、巨量影视（api.juliang.live）官方均无关联、未获官方授权或背书。

实现过程中参考了以下公开 GitHub 项目（仅用于协议研究与互操作性适配）：

1. **kun-5201/animerep-ios** — <https://github.com/kun-5201/animerep-ios>
   - 参考内容：动漫共和国 `/app` API 协议、加密信封、JX 播放解析、`PlayResolver`、`QualitySources` / `DduoSource` 的 4K 画质梯子与多多 App 接口算法。
   - 该项目仓库未声明 LICENSE；本项目未复制其 Swift 源码，仅以独立 JavaScript 重新实现协议逻辑，并在 README / 源码注释中保留出处。
2. **jiujiu532/JoveDM** — <https://github.com/jiujiu532/JoveDM>（MIT）
   - 参考内容：登录 `enum` 字段、PC 端 `/pc` 协议及 VIP 判定链路的公开分析。
3. **my-name-is-alan/idj-plugins** — <https://github.com/my-name-is-alan/idj-plugins>
   - 参考内容：idj1 插件包格式、manifest 与 `host.http.request` 用法示例。
4. 其他零散协议观察：旧版 PC 客户端安装包、Android 官方 App 公开接口结构（仅用于定位 API 端点与字段名）。

## 第三方服务

- 动漫共和国：`bkbfdm.cenmo.fun`（API 回退域名）、`jxbfdm.cenmo.fun`（JX 播放解析）
- 多多影视：`duoduotv.top`、`dduotv01.top`、`*.meilinvps.com`、`*.cmycloud.cn`、`*.tyghyj.com`、`*.tc.qq.com`、`*.bilivideo.com`
- 巨量影视：`api.juliang.live`（MacCMS JSON 目录）、`*.jimaoys88-97.com`（HLS 直链）、`*.dibgrt.com`（分片）、`*.slcache.com`（封面）
- 其它媒体 CDN 域名见 `scripts/build.py` 的 `media_hosts` 与构建后 manifest。

这些服务的可用性、内容与接口随时可能变化；本项目不保证长期可用。

## 合规提示

- 本项目不包含、不托管任何影视文件，只解析公开页面/接口返回的播放地址。
- 请遵守所在国家/地区法律法规，以及相关服务的使用条款；不要将本项目用于商业分发、盗版传播或其他侵权用途。
- 如相关权利人认为本项目存在不当之处，请通过 Issue 联系处理。
