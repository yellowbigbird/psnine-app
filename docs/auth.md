# PSNine 登录

首页导航栏右侧和“我的”页面提供登录入口。登录成功后切换展示的 PSN ID，并清空旧账号的数据缓存。退出登录也清空缓存。启动、恢复到前台及每两分钟重新检查一次官网身份；暂时断网时保留已有状态并提示检查失败。

## 本地 Web 接口

Metro 同源中间件提供以下端点。它们不随静态 Web 导出产物发布。

| 请求 | 输入 | 返回 |
| --- | --- | --- |
| `POST /api/auth/login` | JSON `{username, password}` | `{user: {username, displayName}}` |
| `GET /api/auth/session` | HttpOnly 会话 Cookie | `{user: object或null}` |
| `POST /api/auth/logout` | JSON `{}` 和会话 Cookie | `{user: null}` |

写请求必须来自与 Host 匹配的 Origin，且使用 JSON。错误返回 `{message, code?}`：错误凭证 401，需要官网迁移 409，请求错误 400，来源错误 403，上游不可用 502。密码不记录、不落盘，只传递给官网的 HTTPS 登录接口。

Web 端仅获得随机、不透明的 HttpOnly、SameSite=Strict 会话 Cookie，官网 Cookie 保留在开发服务内存中。每个浏览器会话独立；最长保留 7 天，官网会话过期时失效；重启 npm 服务会清空会话，需要重新登录。页面请求会使用对应会话的官网 Cookie。生产 Web 部署需要独立部署这些端点、HTTPS 及持久化的服务端会话存储。

## 手机端

直接请求官网，通过 Cookie jar 保留 Domain、Path、Secure 和有效期限制。会话保存在 Expo SecureStore，不使用 AsyncStorage 保存凭证。启动时恢复 Cookie，再向官网检查身份。退出时请求 `/sign/out` 并删除本机会话；断网也会删除本机会话。

依赖新增后需重启 Metro；已安装的旧自定义开发包/APK 需要重新构建以包含 SecureStore。Expo Go 需使用与项目 SDK 兼容的版本。

## 官网协议及边界

根据当前官网 `auth.js`，`POST /auth/user/checkUserInfo` 使用 `application/x-www-form-urlencoded`，参数是 `username` 和 `pass`。返回 `2` 后仍需读取主页 `.auth-user` 和用户菜单确认身份，不能只相信 HTTP 200。

返回 `1`、`3` 或带一次性 ticket 的迁移 JSON 时，提示在官网完成手机号绑定，然后返回 App 再登录。注册、密码找回也打开官网；外部浏览器会话与 App 会话独立。

## 验证

```sh
node --test tests/*.test.cjs
npx tsc --noEmit
postman simulation run postman/simulations/psnine-auth.sim.yaml --port 4507 --no-history
# 在另一个终端运行
node tests/auth.simulation.cjs
```

模拟器来自公开官网脚本和已观察页面结构，并非 PSNine 发布的官方 mock。仅使用 `test-player` / `TEST-ONLY-PASSWORD` 虚构凭证，严禁向官网提交这些测试凭证。集成测试验证实际 HTTP 序列；手机端 SecureStore 使用内存适配器。真实账号登录和设备 Cookie/安全存储仍需实际验证。

## 评论和回复

奖杯详情页底部可以发表心得，每条心得的“查看 / 回复评论”可展开楼中楼。首页 `/topic/:id` 主题在 App 内打开，并提供回复输入框；官网关闭回复的帖子会显示提示。未登录时可从输入区进入登录，成功后返回原讨论。

Web 使用独立的 `POST /api/auth/reply`，要求同源 JSON 和服务器保存的登录会话；公开页面代理仍只允许 GET。原生使用已有 SecureStore 会话。两端共用 `lib/discussion/protocol.cjs`：提交前读取当前页面的真实隐藏字段，主评论调用 `/set/comment/ajax`，楼中楼调用 `/set/comson/ajax`，并校验父评论属于当前奖杯页。`/get/comson?id=...` 只读加载楼中楼。

发布按钮会防止重复点击，错误时保留草稿；网络结果不明时不自动重发，提示先刷新评论。网站的手机号绑定、禁言等拒绝信息会显示给用户。

验证：`npm test`、`npx tsc --noEmit`；启动现有 Postman simulation 后运行 `node tests/auth.simulation.cjs`，覆盖 Web/原生评论、楼中楼、CSRF、权限错误和服务器已写入但响应丢失。浏览器已在独立的本地模拟页面验证登录返回、发布后刷新和楼中楼更新。所有模拟评论只发到本地 stand-in；未向官网发布测试评论，Android 真机仍需验证。
