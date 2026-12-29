# 在线链接壳模式 · Nginx 服务端部署规范

当 APK 采用「在线链接壳（`remote`）」模式托管复习总集或单科复习页时，服务端必须配置以下两项核心规则，否则手机端将出现 **首次同步极慢** 或 **版本更新弹窗不生效**：

## 1. 必须开启 Gzip（将大单页压缩至 ~14%，下载提速 6 倍+）

单文件复习网页内联了 SVG 公式与结构式（如 7 MB 的学科页），开启 `gzip_comp_level 6` 后可降至 ~1 MB，APK 端 `CountingInputStream + GZIPInputStream` 将自动走压缩传输并展示精确百分比进度。

## 2. 入口 HTML、`version.json` 与 `.apk` 必须禁止强缓存 + 保证正常 `mtime`

- 严禁解压 tar/zip 产生 `1970-01-01` 零时间戳（否则 WebView 启发式缓存会缓存长达 5+ 年）。
- 覆盖文件后务必确保文件修改时间为当前时间（`touch`），并在 Nginx 中显式下发 `Cache-Control: no-cache, no-store, must-revalidate`。

## 参考配置片段

```nginx
server {
    listen 443 ssl;
    http2 on;
    server_name review.example.com;
    root /www/wwwroot/review-hub;
    index index.html;
    charset utf-8;
    error_page 404 /404.html;

    gzip on;
    gzip_comp_level 6;
    gzip_min_length 1024;
    gzip_vary on;
    gzip_types text/plain text/css application/json application/javascript text/xml application/xml image/svg+xml;

    location = / {
        add_header Cache-Control "no-cache, no-store, must-revalidate" always;
        add_header Pragma "no-cache" always;
        expires -1;
        try_files /index.html =404;
    }

    location = /index.html {
        add_header Cache-Control "no-cache, no-store, must-revalidate" always;
        add_header Pragma "no-cache" always;
        expires -1;
    }

    location = /version.json {
        add_header Cache-Control "no-cache, no-store, must-revalidate" always;
        add_header Pragma "no-cache" always;
        expires -1;
    }

    location ~* \.apk$ {
        add_header Cache-Control "no-cache, must-revalidate" always;
        expires -1;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }

    location /data {
        expires 7d;
        add_header Cache-Control "public";
    }
}
```
