# Paper Digest

Linux 桌面论文阅读器。打开本地 PDF，或输入 arXiv 编号、摘要页、PDF 链接，导入后即可阅读。选择原文可以高亮、记笔记、点击「问 AI」后编辑问题，再点击「发送问题」。点击已保存的选段可返回原文。

## 启动与打包

构建需要 Linux、Node.js 20 或更新版本、npm，以及能下载 npm 包和 Electron 构建资源的网络。在项目目录运行：

```sh
npm install
npm start
```

在限制用户命名空间的 Ubuntu 上，`npm start` 会检查系统 Chrome 或 Chromium 的沙箱辅助程序。权限和接口版本匹配时，它会在本项目的 Electron 安装目录中链接该程序。此步骤无需 sudo。

生成独立桌面应用：

```sh
npm run dist
```

在 `release/` 中打开生成的 AppImage。如果系统文件管理器要求执行权限，先在文件属性中勾选允许执行。系统缺少 FUSE 时可通过 AppImage 的 `--appimage-extract-and-run` 选项启动。打包后阅读和记笔记无需启动开发服务。

首次启动默认使用暗灰色主题。「设置」左侧的月亮或太阳图标按钮切换界面和 PDF 页面的显示配色，重启后保留选择。

右上角「设置」里的「界面语言 / Language」可切换简体中文或 English，重启后保留选择。

## AI 问答

先在终端登录 Codex CLI 或 Claude Code。应用优先检测 PATH、`~/.local/bin` 和 `/usr/local/bin`；也可以在右上角「设置」中选择实际可执行文件。Codex 需要支持 `codex exec --ignore-user-config --ephemeral`，Claude 需要支持 `claude -p --tools ""`。回答使用对应工具的登录凭据和服务。

点击「问 AI」会预填可修改的解释请求。发送时会附上论文标题、可定位的章节、选段、页码、附近各约 1,500 字符以及该选段保留的历史问答。模型按提问语言回答。生成过程中可以取消。失败后侧栏保留原问题，可更换工具再试。笔记和问题草稿随编辑保存。右键侧栏选段可删除整条记录；右键一轮问答可单独删除该问题及回答。两种操作都需要确认。

## 本地数据

PDF 副本与每篇论文的 JSON 记录位于 Electron 用户数据目录下的 `library/`。Linux 默认使用用户配置目录下的 `Paper Digest/`。在「设置」查看实际路径或点击「打开资料库文件夹」。备份时请复制整个资料库目录。CLI 临时目录只在问答期间使用。文件按内容去重，移动原始 PDF 后仍可阅读。单个文件上限为 200 MB。选段需要 PDF 自带文字层；图片扫描页可阅读。

## 验证

`npm test` 验证 arXiv 解析、数据持久化、CLI 请求构造、回复、失败和取消。测试只使用 Node.js 内置模块。桌面验收应另行打开真实双栏 PDF，检查跨行选择、缩放定位、关闭后恢复，以及已登录 CLI 的实际回答。

## 接入交付的 Git 历史

若项目目录包含 `paper-digest-history.bundle` 且尚无 Git 历史，在本机运行 `bash scripts/attach-history.sh`。该脚本连接基线和后续提交，保留工作目录中的文件。执行后可用 `git log --oneline` 查看版本。
