# 舒活 Android TV / Limber Android TV

## 构建 / Build

先在仓库根目录构建网页（`../dist`），再运行脚本。脚本首次运行会在仓库外生成签名密钥。

Build the web app into `../dist` first, then run the script. The first run creates a local signing keystore outside the repo.

```bash
./android/build.sh
LIMBER_URL=http://192.168.1.5:8080 ./android/build.sh
LIMBER_AUTOSTART=1 ./android/build.sh
```

`LIMBER_URL` 指向家庭服务器，3 秒无响应自动切回内置离线版。`LIMBER_AUTOSTART=1` 开启开机自启（默认关闭）。
Android 10 及以上默认禁止从 `BOOT_COMPLETED` 后台启动界面，仅在系统放行、设为桌面或授予悬浮窗权限的电视盒子上生效。

`LIMBER_URL` opens the home server first and falls back to the bundled offline copy within 3 seconds. `LIMBER_AUTOSTART=1` enables boot launch (off by default).
Android 10 and later forbid background activity launch from `BOOT_COMPLETED` unless the device grants an exemption, uses this app as Home, or allows drawing over other apps.

## U 盘安装 / Install by USB stick

1. 将生成的 `android/build/limber-tv.apk` 拷到 FAT32 格式 U 盘根目录。
2. 插入电视或盒子 USB 口，打开「文件管理」找到该 APK。
3. 按提示允许安装未知来源应用，确认安装。

1. Copy `android/build/limber-tv.apk` to a FAT32 USB drive.
2. Plug the drive into the TV or box and open its file manager.
3. Allow unknown app installs if asked, then install the APK.

## adb 安装 / Install by adb

在电视「设置」中开启 ADB 调试，记下局域网 IP 后执行：

Enable ADB debugging in TV settings, find its LAN IP, and run:

```bash
adb connect 192.168.1.20:5555
adb install -r android/build/limber-tv.apk
```
