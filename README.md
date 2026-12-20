# 同路小站 · 移动报名与预约演示

一个只用合成数据的 React H5。可以亲自走完七步报名、查询注明出处的示例政策、选站点、预约、改约和撤销。演示不接受真实申请，不读取电话簿或位置，也不会录音、外呼或发送通知。AI 向导使用预设对话，不评估求职者。

<a href="docs/screens/390-100-start.png"><img src="docs/screens/390-100-start.png" width="30%" alt="开始体验与同意入口"></a>
<a href="docs/screens/390-100-policy.png"><img src="docs/screens/390-100-policy.png" width="30%" alt="查看带有来源的政策卡"></a>
<a href="docs/screens/390-100-booked.png"><img src="docs/screens/390-100-booked.png" width="30%" alt="预约结果与改约入口"></a>

## 用一分钟试走一次

下载或克隆仓库。在项目根目录执行下面的命令。需要 Docker Engine 与 Compose v2，第一次需取得 Python 3.12 官方基础镜像。浏览器资源已经构建，无需账号、密钥或付费模型。

```sh
docker compose up --build
```

1. 打开 [二维码入口](http://127.0.0.1:18070/?source_channel=qr)。先不勾选同意，确认无法开始，试用咨询电话的模拟出口。
2. 同意后依次选择七个示例。可在中途断开网络，再恢复并刷新页面，进度应保持。点「了解站点政策」查看出处和适用范围。
3. 选择示例站点、时段，确认预约。可以打开到站提示、改约或取消。演示不会建立真实预约。
4. 打开「我的资料」更正其中一项，导出 JSON，最后删除资料。删除会撤回演示同意、清除本次会话和关联预约。本地另存的文件仍由使用者保管。

还可试用 [未成年情景](http://127.0.0.1:18070/?scenario=minor)。流程会在登记前停止。体验「转人工」可另开一个新标签页。模拟记录仅在进程内保留，30 分钟后失效。浏览器在当前标签页临时保留会话标识。请勿将本地样例暴露到公网。

按 Ctrl+C 停止服务。若端口冲突，设置环境变量 `TONG_LU_PORT` 后重新启动。已有镜像可直接运行 `docker compose up`。需要重建前端时见下文。

## 复核代码与测试

- [验证记录、截图和复跑方式](docs/validation.md)
- [接口文档 OpenAPI 3.1](docs/openapi.json) 与 [接口测试](tests/test_api.py)
- [前端源码](ui)、[模拟服务](mock) 与 [浏览器测试](tests/verify.cjs)
- [浏览器资源摘要](docs/assets.sha256) 与 [第三方许可](THIRD_PARTY_NOTICES.txt)

在装有 Node.js 22、Python 3.12 和 Chrome 或 Edge 的环境中，首次先准备项目工具。测试启动独立的本机临时服务，不覆盖现有会话。

```sh
npm ci --ignore-scripts
npm test
```

`npm test` 校验构建一致性，跑完接口测试后再次从浏览器走完整流程。非默认安装位置可用 `PYTHON` 指定 Python 可执行文件、`TONG_LU_BROWSER` 指定浏览器可执行文件。要对已启动的容器进行测试，可设置 `TONG_LU_URL=http://127.0.0.1:18070`。要保存本次截图，可把 `TONG_LU_CHECKS` 设为新的空目录。

另可用 `npm run build` 更新 dist，或用 `npm run verify` 确认 dist、第三方声明和摘要与源码一致。改动前端后重新运行 `docker compose up --build`。

## 接入边界

本项目以虚构站点为例。前端使用 React 18 和本地 SVG。轻量模拟服务用 Python 3.12 标准库实现，供前端独立试跑，覆盖对话、同意、资料、站点及预约接口。接口未明确的路径和字段为示例约定。生产 FastAPI 服务、数据库、模型、人员资料保管及用工决定均留在集成方系统。

语音入口只演示字幕确认、失败回退和重试。电话、导航和人工接手都显示模拟结果。演示不含真实听写、外部地图、真实身份验证、生产隐私政策、小程序发布或生产部署。真实设备字号、听写权限和运营商网络需要另行验证。

由 NovaLabs 借助 AI 制作，供技术评估。代码示例未附额外开源授权，第三方组件保留各自许可。
