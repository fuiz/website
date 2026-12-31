title: 如果 Fuiz 无法使用
description: Fuiz 无法使用时怎么办：是否出了故障、需要什么设备，以及学校网络需要允许什么。
words: 问题 错误 故障 报错 打不开 崩溃 宕机 离线 状态 慢 卡 加载 被屏蔽 防火墙 网络 wifi 无线网 学校 校园网 白名单 放行 域名 代理 浏览器 要求 chromebook ipad 平板 笔记本 客服 联系 反馈 自建 部署

## 查看 Fuiz 是否出了故障 {#check-if-fuiz-is-down}

[status.fuiz.org](https://status.fuiz.org) 显示网站、游戏和图片是否正常运行。

## 可以使用的设备 {#which-devices-work}

Fuiz 在手机、平板电脑和电脑的浏览器中运行。使用最新版本的 Chrome、Edge、Firefox 或 Safari。每位玩家都需要一台设备，组队时也一样。

## 如果学校或公司屏蔽了 Fuiz {#if-a-school-or-company-blocks-fuiz}

用移动数据试试 Fuiz。如果可以使用，就是网络屏蔽了它。把以下地址发给网络管理员，请他们全部放行：

- `fuiz.org` 是网站。
- `api.fuiz.org` 负责运行游戏。它在 443 端口上使用安全的 WebSocket 连接。
- `corkboard.fuiz.org` 提供游戏中的图片。
- `api.openverse.org` 和 `upload.wikimedia.org` 只用于搜索图片。

## 如果玩家无法加入 {#if-a-player-can-t-join}

[加入游戏](/help/join)说明了代码、名字或连接出问题时怎么办。

## 在自己的服务器上运行 Fuiz {#run-fuiz-on-your-own-server}

任何人都可以运行一份 Fuiz。[GitLab 上的指南](https://gitlab.com/fuiz/self-hosted)说明了如何用 Docker 来运行。

## 联系我们 {#write-to-us}

如果仍有问题，发邮件到 [info@fuiz.org](mailto:info@fuiz.org)。说明发生了什么，以及你使用的设备和浏览器。
