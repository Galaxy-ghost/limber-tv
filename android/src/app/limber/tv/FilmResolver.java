package app.limber.tv;

import android.content.Context;
import android.net.Uri;
import android.os.SystemClock;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Resolves online film sources on demand, caches playable links for at most 90 minutes,
 * and rotates across mirrors and fallback sources on retries or dead links.
 */
final class FilmResolver {
    private static final String TAG = "LimberTV";
    static final String USER_AGENT =
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) "
            + "Chrome/120.0.0.0 Safari/537.36";
    static final String BILIBILI_REFERER = "https://www.bilibili.com/";

    private static final long CACHE_TTL_MS = 90L * 60L * 1000L;
    private static final long REFRESH_COOLDOWN_MS = 15_000L;
    private static final long API_INTERVAL_MS = 500L;
    private static final int API_CONNECT_TIMEOUT_MS = 6000;
    private static final int API_READ_TIMEOUT_MS = 8000;
    private static final int MEDIA_CONNECT_TIMEOUT_MS = 8000;
    private static final int MEDIA_READ_TIMEOUT_MS = 15000;
    private static final int MAX_REDIRECTS = 5;
    private static final int MAX_API_BODY_BYTES = 2 * 1024 * 1024;

    static final class Candidate {
        final String url;
        final String referer;

        Candidate(String url, String referer) {
            this.url = url;
            this.referer = referer;
        }
    }

    static final class Upstream {
        final HttpURLConnection connection;
        final int statusCode;
        final String reasonPhrase;
        final String contentType;
        final String contentRange;
        final String contentLength;
        final InputStream stream;

        Upstream(
            HttpURLConnection connection,
            int statusCode,
            String reasonPhrase,
            String contentType,
            String contentRange,
            String contentLength,
            InputStream stream
        ) {
            this.connection = connection;
            this.statusCode = statusCode;
            this.reasonPhrase = reasonPhrase;
            this.contentType = contentType;
            this.contentRange = contentRange;
            this.contentLength = contentLength;
            this.stream = stream;
        }
    }

    private static final class CacheEntry {
        final long createdAtMs;
        final List<Candidate> candidates = new ArrayList<>();
        final Set<String> seenUrls = new HashSet<>();
        final Set<String> deadUrls = new HashSet<>();
        int nextSourceIndex;
        int bilibiliStep; // 0 = resolve html5, 1 = resolve fnval=1 mirrors
        long currentCid;

        CacheEntry(long createdAtMs) {
            this.createdAtMs = createdAtMs;
        }

        void addCandidate(String url, String referer) {
            if (url == null || url.isEmpty() || !seenUrls.add(url)) {
                return;
            }
            candidates.add(new Candidate(url, referer));
        }

        List<Candidate> liveCandidates() {
            List<Candidate> live = new ArrayList<>();
            for (Candidate c : candidates) {
                if (!deadUrls.contains(c.url)) {
                    live.add(c);
                }
            }
            return live;
        }
    }

    private final Context context;
    private final Map<String, CacheEntry> cache = new HashMap<>();
    private final Map<String, Object> filmLocks = new HashMap<>();
    private final Object apiRateLock = new Object();
    private long lastApiCallMs;

    FilmResolver(Context context) {
        this.context = context.getApplicationContext();
    }

    void clearCache() {
        synchronized (cache) {
            cache.clear();
        }
    }

    void markDead(String filmId, String url) {
        if (filmId == null || url == null) {
            return;
        }
        synchronized (lockFor(filmId)) {
            CacheEntry entry;
            synchronized (cache) {
                entry = cache.get(filmId);
            }
            if (entry != null) {
                entry.deadUrls.add(url);
            }
        }
    }

    /**
     * Opens an upstream MP4 stream for {@code film} and {@code retry}, automatically advancing
     * past dead mirrors or sources until a live stream (200/206/416) answers.
     */
    Upstream open(FilmCatalogue.Film film, int retry, String rangeHeader, boolean headOnly) {
        int startIndex = Math.max(0, retry);
        Set<String> tried = new HashSet<>();
        boolean refreshed = false;

        for (int attempt = 0; attempt < 12; attempt++) {
            Candidate candidate = selectUntried(film, startIndex, tried);
            if (candidate == null) {
                if (!refreshed && resetIfStale(film.id)) {
                    refreshed = true;
                    tried.clear();
                    continue;
                }
                return null;
            }
            tried.add(candidate.url);

            Upstream upstream = connectMedia(candidate, rangeHeader, headOnly);
            if (upstream != null) {
                return upstream;
            }
            markDead(film.id, candidate.url);
        }
        return null;
    }

    private Candidate selectUntried(
        FilmCatalogue.Film film,
        int startIndex,
        Set<String> tried
    ) {
        synchronized (lockFor(film.id)) {
            CacheEntry entry = getOrCreateEntry(film.id, false);
            while (true) {
                ensureLiveCount(entry, film, startIndex + 1);
                List<Candidate> live = entry.liveCandidates();
                if (!live.isEmpty()) {
                    int n = live.size();
                    int base = startIndex % n;
                    for (int offset = 0; offset < n; offset++) {
                        Candidate c = live.get((base + offset) % n);
                        if (!tried.contains(c.url)) {
                            return c;
                        }
                    }
                }
                if (!expandNextTier(entry, film)) {
                    return null;
                }
            }
        }
    }

    private boolean resetIfStale(String filmId) {
        synchronized (lockFor(filmId)) {
            synchronized (cache) {
                CacheEntry entry = cache.get(filmId);
                if (entry == null || !canRefresh(entry)) {
                    return false;
                }
                cache.remove(filmId);
                return true;
            }
        }
    }

    private static boolean canRefresh(CacheEntry entry) {
        return SystemClock.elapsedRealtime() - entry.createdAtMs >= REFRESH_COOLDOWN_MS;
    }

    private CacheEntry getOrCreateEntry(String filmId, boolean forceNew) {
        long now = SystemClock.elapsedRealtime();
        synchronized (cache) {
            CacheEntry entry = cache.get(filmId);
            if (forceNew || entry == null || now - entry.createdAtMs >= CACHE_TTL_MS) {
                entry = new CacheEntry(now);
                cache.put(filmId, entry);
            }
            return entry;
        }
    }

    private Object lockFor(String filmId) {
        synchronized (filmLocks) {
            Object lock = filmLocks.get(filmId);
            if (lock == null) {
                lock = new Object();
                filmLocks.put(filmId, lock);
            }
            return lock;
        }
    }

    private void ensureLiveCount(CacheEntry entry, FilmCatalogue.Film film, int needed) {
        while (entry.liveCandidates().size() < needed) {
            if (!expandNextTier(entry, film)) {
                break;
            }
        }
    }

    private boolean expandNextTier(CacheEntry entry, FilmCatalogue.Film film) {
        while (entry.nextSourceIndex < film.sources.size()) {
            FilmCatalogue.Source source = film.sources.get(entry.nextSourceIndex);
            if (FilmCatalogue.SITE_URL.equals(source.site)) {
                entry.nextSourceIndex++;
                entry.bilibiliStep = 0;
                entry.currentCid = 0;
                int before = entry.candidates.size();
                entry.addCandidate(source.url, null);
                if (entry.candidates.size() > before) {
                    return true;
                }
                continue;
            }
            if (FilmCatalogue.SITE_BILIBILI.equals(source.site)) {
                if (entry.bilibiliStep == 0) {
                    entry.bilibiliStep = 1;
                    long cid = fetchBilibiliCid(source.id, source.page);
                    if (cid <= 0) {
                        entry.nextSourceIndex++;
                        entry.bilibiliStep = 0;
                        entry.currentCid = 0;
                        continue;
                    }
                    entry.currentCid = cid;
                    int before = entry.candidates.size();
                    fetchBilibiliPlayUrl(
                        entry, source.id, cid,
                        "platform=html5&high_quality=1&qn=80",
                        null
                    );
                    if (entry.candidates.size() > before) {
                        return true;
                    }
                    // No html5 stream available for this video; fall through immediately to fnval=1.
                }
                if (entry.bilibiliStep == 1) {
                    long cid = entry.currentCid;
                    entry.nextSourceIndex++;
                    entry.bilibiliStep = 0;
                    entry.currentCid = 0;
                    if (cid <= 0) {
                        continue;
                    }
                    int before = entry.candidates.size();
                    fetchBilibiliPlayUrl(
                        entry, source.id, cid,
                        "fnval=1&qn=64",
                        BILIBILI_REFERER
                    );
                    if (entry.candidates.size() > before) {
                        return true;
                    }
                }
                continue;
            }
            entry.nextSourceIndex++;
        }
        return false;
    }

    private long fetchBilibiliCid(String bvid, int page) {
        String url = "https://api.bilibili.com/x/web-interface/view?bvid=" + Uri.encode(bvid);
        JSONObject json = fetchApiJson(url);
        if (json == null || json.optInt("code", -1) != 0) {
            return -1;
        }
        JSONObject data = json.optJSONObject("data");
        if (data == null) {
            return -1;
        }
        JSONArray pages = data.optJSONArray("pages");
        if (pages != null && pages.length() > 0) {
            for (int i = 0; i < pages.length(); i++) {
                JSONObject p = pages.optJSONObject(i);
                if (p != null && p.optInt("page", -1) == page) {
                    long cid = p.optLong("cid", -1);
                    if (cid > 0) {
                        return cid;
                    }
                }
            }
            int idx = Math.min(Math.max(0, page - 1), pages.length() - 1);
            JSONObject fallback = pages.optJSONObject(idx);
            if (fallback != null) {
                long cid = fallback.optLong("cid", -1);
                if (cid > 0) {
                    return cid;
                }
            }
        }
        return data.optLong("cid", -1);
    }

    private void fetchBilibiliPlayUrl(
        CacheEntry entry,
        String bvid,
        long cid,
        String query,
        String referer
    ) {
        String url = "https://api.bilibili.com/x/player/playurl?bvid=" + Uri.encode(bvid)
            + "&cid=" + cid + "&" + query;
        JSONObject json = fetchApiJson(url);
        if (json == null || json.optInt("code", -1) != 0) {
            return;
        }
        JSONObject data = json.optJSONObject("data");
        if (data == null) {
            return;
        }
        JSONArray durl = data.optJSONArray("durl");
        if (durl == null || durl.length() == 0) {
            return;
        }
        JSONObject first = durl.optJSONObject(0);
        if (first == null) {
            return;
        }
        addIfHttp(entry, first.optString("url", ""), referer);
        JSONArray backups = first.optJSONArray("backup_url");
        if (backups != null) {
            for (int i = 0; i < backups.length(); i++) {
                addIfHttp(entry, backups.optString(i, ""), referer);
            }
        }
    }

    private static void addIfHttp(CacheEntry entry, String rawUrl, String referer) {
        if (rawUrl == null) {
            return;
        }
        String trimmed = rawUrl.trim();
        if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
            entry.addCandidate(trimmed, referer);
        }
    }

    private JSONObject fetchApiJson(String url) {
        throttleApi();
        HttpURLConnection conn = null;
        try {
            conn = TlsSupport.openConnection(context, url);
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(API_CONNECT_TIMEOUT_MS);
            conn.setReadTimeout(API_READ_TIMEOUT_MS);
            conn.setInstanceFollowRedirects(true);
            conn.setRequestProperty("User-Agent", USER_AGENT);
            conn.setRequestProperty("Accept", "application/json");
            int status = conn.getResponseCode();
            if (status != 200) {
                Log.w(TAG, "API returned HTTP " + status + " for " + Uri.parse(url).getPath());
                return null;
            }
            try (InputStream in = conn.getInputStream()) {
                byte[] body = readBounded(in, MAX_API_BODY_BYTES);
                return new JSONObject(new String(body, StandardCharsets.UTF_8));
            }
        } catch (IOException | JSONException e) {
            Log.w(TAG, "API request failed for " + Uri.parse(url).getPath() + ": " + e.getMessage());
            return null;
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
        }
    }

    private void throttleApi() {
        synchronized (apiRateLock) {
            long now = SystemClock.elapsedRealtime();
            long wait = API_INTERVAL_MS - (now - lastApiCallMs);
            if (wait > 0 && lastApiCallMs > 0) {
                try {
                    Thread.sleep(wait);
                } catch (InterruptedException ie) {
                    Thread.currentThread().interrupt();
                }
            }
            lastApiCallMs = SystemClock.elapsedRealtime();
        }
    }

    private Upstream connectMedia(Candidate candidate, String rangeHeader, boolean headOnly) {
        String currentUrl = candidate.url;
        for (int hop = 0; hop <= MAX_REDIRECTS; hop++) {
            HttpURLConnection conn = null;
            try {
                conn = TlsSupport.openConnection(context, currentUrl);
                conn.setRequestMethod(headOnly ? "HEAD" : "GET");
                conn.setConnectTimeout(MEDIA_CONNECT_TIMEOUT_MS);
                conn.setReadTimeout(MEDIA_READ_TIMEOUT_MS);
                conn.setInstanceFollowRedirects(false);
                conn.setRequestProperty("User-Agent", USER_AGENT);
                conn.setRequestProperty("Accept-Encoding", "identity");
                if (candidate.referer != null) {
                    conn.setRequestProperty("Referer", candidate.referer);
                }
                if (rangeHeader != null && !rangeHeader.isEmpty()) {
                    conn.setRequestProperty("Range", rangeHeader);
                }

                int status = conn.getResponseCode();
                if (isRedirect(status)) {
                    String location = conn.getHeaderField("Location");
                    conn.disconnect();
                    conn = null;
                    if (location == null || location.isEmpty()) {
                        return null;
                    }
                    String next = resolveRedirect(currentUrl, location);
                    if (next == null) {
                        return null;
                    }
                    currentUrl = next;
                    continue;
                }

                if (status == 200 || status == 206 || status == 416) {
                    String contentType = conn.getContentType();
                    if (contentType == null || contentType.isEmpty()
                        || "application/octet-stream".equalsIgnoreCase(contentType)) {
                        contentType = "video/mp4";
                    } else {
                        int semi = contentType.indexOf(';');
                        if (semi > 0) {
                            contentType = contentType.substring(0, semi).trim();
                        }
                    }
                    String reason = conn.getResponseMessage();
                    if (reason == null || reason.isEmpty()) {
                        reason = status == 206 ? "Partial Content"
                            : (status == 416 ? "Range Not Satisfiable" : "OK");
                    }
                    InputStream stream = null;
                    if (!headOnly && status != 416) {
                        stream = conn.getInputStream();
                    }
                    return new Upstream(
                        conn,
                        status,
                        reason,
                        contentType,
                        conn.getHeaderField("Content-Range"),
                        conn.getHeaderField("Content-Length"),
                        stream
                    );
                }

                Log.w(TAG, "Media mirror returned HTTP " + status);
                conn.disconnect();
                return null;
            } catch (IOException e) {
                Log.w(TAG, "Media mirror failed: " + e.getMessage());
                if (conn != null) {
                    conn.disconnect();
                }
                return null;
            }
        }
        return null;
    }

    private static boolean isRedirect(int status) {
        return status == 301 || status == 302 || status == 303 || status == 307 || status == 308;
    }

    private static String resolveRedirect(String baseUrl, String location) {
        try {
            java.net.URL resolved = new java.net.URL(new java.net.URL(baseUrl), location);
            String protocol = resolved.getProtocol();
            if ("http".equalsIgnoreCase(protocol) || "https".equalsIgnoreCase(protocol)) {
                return resolved.toString();
            }
            return null;
        } catch (IOException bad) {
            return null;
        }
    }

    private static byte[] readBounded(InputStream in, int maxBytes) throws IOException {
        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[8192];
            int total = 0;
            int n;
            while ((n = in.read(buf)) >= 0) {
                total += n;
                if (total > maxBytes) {
                    throw new IOException("API response exceeded size limit");
                }
                out.write(buf, 0, n);
            }
            return out.toByteArray();
        }
    }
}
