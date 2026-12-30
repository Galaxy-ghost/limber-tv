# 舒活电视版 / Limber for Android TV

## 中文

先在仓库根目录运行 `npm run build`，再运行：

```bash
./android/build.sh
```

安装包在 `android/build/limber-tv.apk`，不联网也能练内置的操，连上网络后不用家里服务器也能播放内置片单里的在线影片。首次运行会在仓库外生成签名密钥，请备份：换了密钥，旧版本要先卸载才能装新版。

| 变量                                 | 作用                                                                                                                                     |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `LIMBER_URL=http://192.168.1.5:8080` | 先打开家里的服务器。3 秒没有回应，或 10 秒没有打开，就用内置版本，设置和记录不变。在线影片不用服务器，自备的露天电影和小舒陪聊需要服务器 |
| `LIMBER_AUTOSTART=1`                 | 开机自动打开。Android 10 起，系统默认会拦截，只有部分电视盒子放行                                                                        |

**用 U 盘安装**

1. 把 `limber-tv.apk` 拷到 FAT32 格式的 U 盘。
2. 插到电视上，在「文件管理」里打开它。
3. 按提示允许安装未知来源的应用。

**用 adb 安装**

在电视设置里打开 ADB 调试，然后运行：

```bash
adb connect 192.168.1.20:5555
adb install -r android/build/limber-tv.apk
```

## English

Run `npm run build` in the repository root, then:

```bash
./android/build.sh
```

The package is `android/build/limber-tv.apk`. Built-in routines work without a network, and online films play with internet alone, without a home server. The first run creates a signing key outside the repository. Back it up: with a new key, the old version has to be removed before the new one installs.

| Variable                             | Effect                                                                                                                                                                                                                                                                      |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `LIMBER_URL=http://192.168.1.5:8080` | Opens the home server first. If it does not answer within 3 seconds, or the app does not start within 10, the built-in copy opens with the same settings and records. Online films work without a server; only the household's own cinema folder and the companion need one |
| `LIMBER_AUTOSTART=1`                 | Opens at boot. Android 10 and later block this by default, and only some TV boxes allow it                                                                                                                                                                                  |

To install, open the package from a FAT32 USB stick in the TV's file manager, or turn on ADB debugging and run:

```bash
adb connect 192.168.1.20:5555
adb install -r android/build/limber-tv.apk
```
