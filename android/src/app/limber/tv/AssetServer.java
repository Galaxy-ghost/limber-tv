package app.limber.tv;

import android.content.Context;
import android.content.res.AssetFileDescriptor;
import android.content.res.AssetManager;
import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.FileNotFoundException;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

final class AssetServer {
    static final String HOST = "appassets.limber.local";
    static final String ORIGIN = "https://" + HOST;
    static final String START_URL = ORIGIN + "/";

    private static final String ASSET_PREFIX = "www/";
    private static final String INDEX_ASSET = ASSET_PREFIX + "index.html";
    private static final byte[] EMPTY_BODY = new byte[0];
    private static final byte[] EMPTY_SHELL_HTML = (
        "<!doctype html><meta charset=\"utf-8\">"
            + "<style>html,body{margin:0;height:100%;background:#A80A24;color:#fff;"
            + "font:700 48px/1.4 sans-serif;display:flex;align-items:center;justify-content:center}</style>"
            + "<div>舒活</div>"
            + "<script>window.limberAtHome=true;</script>"
    ).getBytes(StandardCharsets.UTF_8);

    private static final Map<String, String> MIME_TYPES = new HashMap<>();

    static {
        MIME_TYPES.put("html", "text/html");
        MIME_TYPES.put("htm", "text/html");
        MIME_TYPES.put("js", "application/javascript");
        MIME_TYPES.put("mjs", "application/javascript");
        MIME_TYPES.put("css", "text/css");
        MIME_TYPES.put("json", "application/json");
        MIME_TYPES.put("webmanifest", "application/manifest+json");
        MIME_TYPES.put("svg", "image/svg+xml");
        MIME_TYPES.put("txt", "text/plain");
        MIME_TYPES.put("vtt", "text/vtt");
        MIME_TYPES.put("xml", "application/xml");
        MIME_TYPES.put("png", "image/png");
        MIME_TYPES.put("jpg", "image/jpeg");
        MIME_TYPES.put("jpeg", "image/jpeg");
        MIME_TYPES.put("gif", "image/gif");
        MIME_TYPES.put("webp", "image/webp");
        MIME_TYPES.put("ico", "image/x-icon");
        MIME_TYPES.put("woff", "font/woff");
        MIME_TYPES.put("woff2", "font/woff2");
        MIME_TYPES.put("ttf", "font/ttf");
        MIME_TYPES.put("otf", "font/otf");
        MIME_TYPES.put("wasm", "application/wasm");
        MIME_TYPES.put("mp3", "audio/mpeg");
        MIME_TYPES.put("wav", "audio/wav");
        MIME_TYPES.put("ogg", "audio/ogg");
        MIME_TYPES.put("oga", "audio/ogg");
        MIME_TYPES.put("opus", "audio/opus");
        MIME_TYPES.put("m4a", "audio/mp4");
        MIME_TYPES.put("aac", "audio/aac");
        MIME_TYPES.put("flac", "audio/flac");
        MIME_TYPES.put("mp4", "video/mp4");
        MIME_TYPES.put("m4v", "video/mp4");
        MIME_TYPES.put("webm", "video/webm");
        MIME_TYPES.put("ogv", "video/ogg");
    }

    private final Context context;
    private final AssetManager assets;
    private final FilmResolver filmResolver;
    private volatile FilmCatalogue catalogue;

    AssetServer(Context context) {
        this.context = context.getApplicationContext();
        this.assets = this.context.getAssets();
        this.filmResolver = new FilmResolver(this.context);
    }

    void clearFilmCache() {
        filmResolver.clearCache();
    }

    private FilmCatalogue getCatalogue() {
        FilmCatalogue loaded = catalogue;
        if (loaded == null) {
            synchronized (this) {
                loaded = catalogue;
                if (loaded == null) {
                    loaded = FilmCatalogue.load(assets);
                    catalogue = loaded;
                }
            }
        }
        return loaded;
    }

    static boolean isBundledOrigin(Uri uri) {
        if (uri == null) {
            return false;
        }
        int port = uri.getPort();
        return "https".equalsIgnoreCase(uri.getScheme())
            && HOST.equalsIgnoreCase(uri.getHost())
            && (port == -1 || port == 443);
    }

    WebResourceResponse handle(WebResourceRequest request) {
        String method = request.getMethod();
        boolean headOnly = "HEAD".equalsIgnoreCase(method);
        if (!headOnly && !"GET".equalsIgnoreCase(method)) {
            return plainError(405, "Method Not Allowed");
        }

        Uri uri = request.getUrl();
        String rawPath = uri.getPath();
        if ("/api/films".equals(rawPath)) {
            return serveFilmsApi(headOnly);
        }
        if (rawPath != null && rawPath.startsWith("/films/")) {
            return serveFilm(uri, rawPath.substring("/films/".length()), request, headOnly);
        }

        String relPath = normalizePath(rawPath);
        if (relPath == null) {
            return plainError(403, "Forbidden");
        }

        String rangeHeader = findHeader(request.getRequestHeaders(), "Range");
        WebResourceResponse direct = serveAsset(ASSET_PREFIX + relPath, rangeHeader, headOnly);
        if (direct != null) {
            return direct;
        }

        if (request.isForMainFrame()) {
            WebResourceResponse page = serveAsset(INDEX_ASSET, rangeHeader, headOnly);
            return page != null ? page : inlineShellResponse(headOnly);
        }

        return plainError(404, "Not Found");
    }

    private WebResourceResponse serveFilmsApi(boolean headOnly) {
        byte[] body = getCatalogue().apiResponse(context);
        Map<String, String> headers = new HashMap<>();
        headers.put("Cache-Control", "no-store");
        headers.put("Content-Length", Integer.toString(body.length));
        InputStream stream = headOnly
            ? new ByteArrayInputStream(EMPTY_BODY)
            : new ByteArrayInputStream(body);
        return new WebResourceResponse("application/json", "utf-8", 200, "OK", headers, stream);
    }

    private WebResourceResponse serveFilm(
        Uri uri,
        String id,
        WebResourceRequest request,
        boolean headOnly
    ) {
        if (!FilmCatalogue.isSafeId(id)) {
            return plainError(404, "Not Found");
        }
        FilmCatalogue.Film film = getCatalogue().find(id);
        if (film == null) {
            return plainError(404, "Not Found");
        }
        if (!FilmCatalogue.isOnline(context)) {
            return plainError(503, "Service Unavailable");
        }
        int retry = parseRetry(uri.getQueryParameter("retry"));
        String rangeHeader = findHeader(request.getRequestHeaders(), "Range");

        FilmResolver.Upstream upstream = filmResolver.open(film, retry, rangeHeader, headOnly);
        if (upstream == null) {
            return plainError(502, "Bad Gateway");
        }

        Map<String, String> headers = new HashMap<>();
        headers.put("Accept-Ranges", "bytes");
        headers.put("Cache-Control", "no-store");
        if (upstream.contentRange != null) {
            headers.put("Content-Range", upstream.contentRange);
        }
        if (upstream.contentLength != null) {
            headers.put("Content-Length", upstream.contentLength);
        }

        if (headOnly || upstream.statusCode == 416 || upstream.stream == null) {
            upstream.connection.disconnect();
            return new WebResourceResponse(
                upstream.contentType, null,
                upstream.statusCode, upstream.reasonPhrase,
                headers, new ByteArrayInputStream(EMPTY_BODY)
            );
        }

        long rangeStart = upstream.statusCode == 206
            ? parseContentRangeStart(upstream.contentRange)
            : 0L;
        return new WebResourceResponse(
            upstream.contentType, null,
            upstream.statusCode, upstream.reasonPhrase,
            headers, new DisconnectingInputStream(upstream.stream, upstream.connection, rangeStart)
        );
    }

    private static long parseContentRangeStart(String contentRange) {
        if (contentRange == null) {
            return 0L;
        }
        String trimmed = contentRange.trim();
        if (!trimmed.toLowerCase(Locale.US).startsWith("bytes ")) {
            return 0L;
        }
        int dash = trimmed.indexOf('-', 6);
        if (dash <= 6) {
            return 0L;
        }
        try {
            long start = Long.parseLong(trimmed.substring(6, dash).trim());
            return Math.max(0L, start);
        } catch (NumberFormatException ignored) {
            return 0L;
        }
    }

    private static int parseRetry(String raw) {
        if (raw == null || raw.isEmpty()) {
            return 0;
        }
        try {
            return Math.max(0, Integer.parseInt(raw.trim()));
        } catch (NumberFormatException ignored) {
            return 0;
        }
    }

    private WebResourceResponse serveAsset(String assetPath, String rangeHeader, boolean headOnly) {
        String mime = mimeFor(assetPath);
        String charset = charsetFor(mime);

        try {
            AssetFileDescriptor afd = assets.openFd(assetPath);
            return serveUncompressed(afd, mime, charset, rangeHeader, headOnly);
        } catch (FileNotFoundException compressedOrMissing) {
            return serveCompressed(assetPath, mime, charset, rangeHeader, headOnly);
        } catch (IOException io) {
            return null;
        }
    }

    private WebResourceResponse serveUncompressed(
        AssetFileDescriptor afd,
        String mime,
        String charset,
        String rangeHeader,
        boolean headOnly
    ) {
        long total = afd.getLength();
        if (rangeHeader != null) {
            long[] range = parseRange(rangeHeader, total);
            if (range == null) {
                closeQuietly(afd);
                return rangeNotSatisfiable(total);
            }
            long start = range[0];
            long end = range[1];
            long length = end - start + 1;
            Map<String, String> headers = rangeHeaders(start, end, total, length);
            if (headOnly) {
                closeQuietly(afd);
                return new WebResourceResponse(mime, charset, 206, "Partial Content", headers,
                    new ByteArrayInputStream(EMPTY_BODY));
            }
            try {
                InputStream raw = afd.createInputStream();
                skipFully(raw, start);
                return new WebResourceResponse(mime, charset, 206, "Partial Content", headers,
                    new BoundedInputStream(raw, length));
            } catch (IOException io) {
                closeQuietly(afd);
                return plainError(500, "Internal Server Error");
            }
        }

        Map<String, String> headers = okHeaders(total);
        if (headOnly) {
            closeQuietly(afd);
            return new WebResourceResponse(mime, charset, 200, "OK", headers,
                new ByteArrayInputStream(EMPTY_BODY));
        }
        try {
            return new WebResourceResponse(mime, charset, 200, "OK", headers,
                afd.createInputStream());
        } catch (IOException io) {
            closeQuietly(afd);
            return plainError(500, "Internal Server Error");
        }
    }

    private WebResourceResponse serveCompressed(
        String assetPath,
        String mime,
        String charset,
        String rangeHeader,
        boolean headOnly
    ) {
        InputStream stream;
        try {
            stream = assets.open(assetPath);
        } catch (IOException missing) {
            return null;
        }

        if (rangeHeader == null && !headOnly) {
            Map<String, String> headers = new HashMap<>();
            headers.put("Accept-Ranges", "bytes");
            return new WebResourceResponse(mime, charset, 200, "OK", headers, stream);
        }

        byte[] data;
        try {
            data = readAll(stream);
        } catch (IOException io) {
            return plainError(500, "Internal Server Error");
        }

        long total = data.length;
        if (rangeHeader != null) {
            long[] range = parseRange(rangeHeader, total);
            if (range == null) {
                return rangeNotSatisfiable(total);
            }
            int start = (int) range[0];
            int length = (int) (range[1] - range[0] + 1);
            Map<String, String> headers = rangeHeaders(range[0], range[1], total, length);
            InputStream body = headOnly
                ? new ByteArrayInputStream(EMPTY_BODY)
                : new ByteArrayInputStream(data, start, length);
            return new WebResourceResponse(mime, charset, 206, "Partial Content", headers, body);
        }

        return new WebResourceResponse(mime, charset, 200, "OK", okHeaders(total),
            new ByteArrayInputStream(EMPTY_BODY));
    }

    static String normalizePath(String rawPath) {
        if (rawPath == null || rawPath.isEmpty() || "/".equals(rawPath)) {
            return "index.html";
        }
        String[] parts = rawPath.split("/");
        StringBuilder clean = new StringBuilder();
        for (String part : parts) {
            if (part.isEmpty() || ".".equals(part)) {
                continue;
            }
            if ("..".equals(part) || part.indexOf('\\') >= 0 || part.indexOf('\0') >= 0) {
                return null;
            }
            if (clean.length() > 0) {
                clean.append('/');
            }
            clean.append(part);
        }
        return clean.length() == 0 ? "index.html" : clean.toString();
    }

    static long[] parseRange(String header, long total) {
        if (total <= 0) {
            return null;
        }
        String value = header.trim();
        if (!value.toLowerCase(Locale.US).startsWith("bytes=")) {
            return null;
        }
        String spec = value.substring(6).trim();
        int comma = spec.indexOf(',');
        if (comma >= 0) {
            spec = spec.substring(0, comma).trim();
        }
        int dash = spec.indexOf('-');
        if (dash < 0) {
            return null;
        }
        String startText = spec.substring(0, dash).trim();
        String endText = spec.substring(dash + 1).trim();
        try {
            long start;
            long end;
            if (startText.isEmpty()) {
                long suffix = Long.parseLong(endText);
                if (suffix <= 0) {
                    return null;
                }
                start = Math.max(0L, total - suffix);
                end = total - 1;
            } else {
                start = Long.parseLong(startText);
                end = endText.isEmpty() ? total - 1 : Long.parseLong(endText);
                if (end >= total) {
                    end = total - 1;
                }
            }
            if (start < 0 || start >= total || start > end) {
                return null;
            }
            return new long[]{start, end};
        } catch (NumberFormatException badNumber) {
            return null;
        }
    }

    private static String findHeader(Map<String, String> headers, String name) {
        if (headers == null) {
            return null;
        }
        for (Map.Entry<String, String> entry : headers.entrySet()) {
            if (name.equalsIgnoreCase(entry.getKey())) {
                return entry.getValue();
            }
        }
        return null;
    }

    private static String mimeFor(String path) {
        int dot = path.lastIndexOf('.');
        int slash = path.lastIndexOf('/');
        if (dot <= slash || dot + 1 >= path.length()) {
            return "application/octet-stream";
        }
        String ext = path.substring(dot + 1).toLowerCase(Locale.US);
        String mime = MIME_TYPES.get(ext);
        return mime != null ? mime : "application/octet-stream";
    }

    private static String charsetFor(String mime) {
        if (mime.startsWith("text/")
            || "application/javascript".equals(mime)
            || "application/json".equals(mime)
            || "application/manifest+json".equals(mime)
            || "application/xml".equals(mime)
            || "image/svg+xml".equals(mime)) {
            return "utf-8";
        }
        return null;
    }

    private static Map<String, String> okHeaders(long total) {
        Map<String, String> headers = new HashMap<>();
        headers.put("Accept-Ranges", "bytes");
        headers.put("Content-Length", Long.toString(total));
        return headers;
    }

    private static Map<String, String> rangeHeaders(long start, long end, long total, long length) {
        Map<String, String> headers = new HashMap<>();
        headers.put("Accept-Ranges", "bytes");
        headers.put("Content-Range", "bytes " + start + "-" + end + "/" + total);
        headers.put("Content-Length", Long.toString(length));
        return headers;
    }

    private static WebResourceResponse rangeNotSatisfiable(long total) {
        Map<String, String> headers = new HashMap<>();
        headers.put("Accept-Ranges", "bytes");
        headers.put("Content-Range", "bytes */" + total);
        return new WebResourceResponse("text/plain", "utf-8", 416, "Range Not Satisfiable",
            headers, new ByteArrayInputStream(EMPTY_BODY));
    }

    private static WebResourceResponse inlineShellResponse(boolean headOnly) {
        Map<String, String> headers = okHeaders(EMPTY_SHELL_HTML.length);
        InputStream body = headOnly
            ? new ByteArrayInputStream(EMPTY_BODY)
            : new ByteArrayInputStream(EMPTY_SHELL_HTML);
        return new WebResourceResponse("text/html", "utf-8", 200, "OK", headers, body);
    }

    private static WebResourceResponse plainError(int code, String reason) {
        return new WebResourceResponse("text/plain", "utf-8", code, reason,
            new HashMap<>(), new ByteArrayInputStream(EMPTY_BODY));
    }

    private static void skipFully(InputStream in, long bytes) throws IOException {
        long remaining = bytes;
        while (remaining > 0) {
            long skipped = in.skip(remaining);
            if (skipped <= 0) {
                if (in.read() < 0) {
                    throw new IOException("Unexpected EOF while skipping asset");
                }
                remaining--;
            } else {
                remaining -= skipped;
            }
        }
    }

    private static byte[] readAll(InputStream in) throws IOException {
        try (InputStream source = in; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[8192];
            int n;
            while ((n = source.read(buf)) >= 0) {
                out.write(buf, 0, n);
            }
            return out.toByteArray();
        }
    }

    private static void closeQuietly(AssetFileDescriptor afd) {
        try {
            afd.close();
        } catch (IOException ignored) {
        }
    }

    /**
     * Chromium's AndroidStreamReaderURLRequestJob calls InputStream.skip(rangeStart) even on a
     * 206 response whose stream already begins at rangeStart. Absorb that leading offset once so
     * seeking lands on the exact requested byte without discarding upstream data.
     */
    private static final class DisconnectingInputStream extends FilterInputStream {
        private final HttpURLConnection connection;
        private long pendingVirtualSkip;
        private boolean closed;

        DisconnectingInputStream(
            InputStream in,
            HttpURLConnection connection,
            long alreadyPositionedAt
        ) {
            super(in);
            this.connection = connection;
            this.pendingVirtualSkip = Math.max(0L, alreadyPositionedAt);
        }

        @Override
        public int read() throws IOException {
            pendingVirtualSkip = 0L;
            return super.read();
        }

        @Override
        public int read(byte[] b, int off, int len) throws IOException {
            pendingVirtualSkip = 0L;
            return super.read(b, off, len);
        }

        @Override
        public long skip(long n) throws IOException {
            if (n <= 0L) {
                return 0L;
            }
            if (pendingVirtualSkip > 0L) {
                long virtualSkipped = Math.min(n, pendingVirtualSkip);
                pendingVirtualSkip -= virtualSkipped;
                if (virtualSkipped == n) {
                    return virtualSkipped;
                }
                return virtualSkipped + super.skip(n - virtualSkipped);
            }
            return super.skip(n);
        }

        @Override
        public void close() throws IOException {
            if (closed) {
                return;
            }
            closed = true;
            try {
                connection.disconnect();
            } finally {
                try {
                    super.close();
                } catch (IOException ignored) {
                }
            }
        }
    }

    private static final class BoundedInputStream extends FilterInputStream {
        private long remaining;

        BoundedInputStream(InputStream in, long limit) {
            super(in);
            this.remaining = limit;
        }

        @Override
        public int read() throws IOException {
            if (remaining <= 0) {
                return -1;
            }
            int value = super.read();
            if (value >= 0) {
                remaining--;
            }
            return value;
        }

        @Override
        public int read(byte[] b, int off, int len) throws IOException {
            if (remaining <= 0) {
                return -1;
            }
            int toRead = (int) Math.min(len, remaining);
            int count = super.read(b, off, toRead);
            if (count > 0) {
                remaining -= count;
            }
            return count;
        }
    }
}
