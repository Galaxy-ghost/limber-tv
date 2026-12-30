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
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.FutureTask;

final class FilmResolver {
    private static final long CACHE_TTL_MS = 90L * 60 * 1000;
    // The page spaces its own retries. This only joins requests that arrive together.
    private static final long REFRESH_COOLDOWN_MS = 1500;
    private static final int HTML5_CALLS = 3;
    private static final String BILIBILI_API = "https://api.bilibili.com/x/";
    static final String USER_AGENT =
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) "
            + "Chrome/120.0.0.0 Safari/537.36";

    static final class Line {
        final String url;
        final String referer;
        volatile long size;
        volatile boolean dead;

        Line(String url, String referer, long size) {
            this.url = url;
            this.referer = referer;
            this.size = size;
        }
    }

    private final Context context;
    private final Map<String, Lines> cache = new HashMap<>();
    private long nextApiCall;

    FilmResolver(Context context) {
        this.context = context;
    }

    void clearCache() {
        synchronized (cache) {
            for (Lines lines : cache.values()) lines.expired = true;
        }
    }

    Playback playback(FilmCatalogue.Film film, int retry) {
        synchronized (cache) {
            Lines lines = cache.get(film.id);
            long now = SystemClock.elapsedRealtime();
            // A seek must stay in the file that the page already plays.
            long total = lines != null && lines.current.retry == retry ? lines.current.total : 0;
            if (lines == null || lines.expired || now - lines.created >= CACHE_TTL_MS
                || (now - lines.created >= REFRESH_COOLDOWN_MS && lines.current.retry != retry
                    && lines.exhausted())) {
                lines = new Lines(this, film.sources);
                cache.put(film.id, lines);
            }
            if (lines.current == null || lines.current.retry != retry) {
                lines.current = new Playback(lines, retry, total);
            }
            return lines.current;
        }
    }

    // Chromium can request many ranges for the same URL, including after a dropped read.
    // Only a new page retry may change the rendition.
    static final class Playback {
        private final Lines lines;
        private final int retry;
        private volatile long total;
        private volatile Line preferred;
        volatile boolean stopped;

        Playback(Lines lines, int retry, long total) {
            this.lines = lines;
            this.retry = retry;
            this.total = total;
        }

        boolean matchesSize(Line line) {
            return total <= 0 || line.size <= 0 || total == line.size;
        }

        synchronized boolean accept(Line line, long length) {
            if ((total > 0 && total != length)
                || (preferred != null && length <= 0 && preferred != line)) {
                return false;
            }
            total = length;
            preferred = line;
            return true;
        }

        Line next(Set<Line> tried) throws IOException {
            return lines.next(this, tried);
        }

        void revive() {
            lines.revive();
        }
    }

    private static final class Lines {
        final FilmResolver resolver;
        final long created = SystemClock.elapsedRealtime();
        final List<FilmCatalogue.Source> sources;
        final List<Line> known = new ArrayList<>();
        final Set<String> keys = new HashSet<>();
        Playback current;
        boolean expired;
        FutureTask<List<Line>> pending;
        int index;
        int biliCall;
        long cid;

        Lines(FilmResolver resolver, List<FilmCatalogue.Source> sources) {
            this.resolver = resolver;
            this.sources = sources;
        }

        synchronized boolean exhausted() {
            if (index < sources.size()) return false;
            for (Line line : known) {
                if (!line.dead) return false;
            }
            return true;
        }

        synchronized void revive() {
            for (Line line : known) line.dead = false;
        }

        private Line select(Playback play, Set<Line> tried) {
            Line preferred = play.preferred;
            if (preferred != null && !preferred.dead && !tried.contains(preferred)) return preferred;

            while (index < sources.size() && FilmCatalogue.SITE_URL.equals(sources.get(index).site)) {
                String url = sources.get(index++).url;
                if (keys.add(url)) known.add(new Line(url, null, 0));
            }
            int count = known.size();
            // An explicit retry can ask for the next unseen line. Larger counts wrap immediately.
            if (preferred == null && play.retry == count && tried.isEmpty() && index < sources.size()) {
                return null;
            }
            for (int i = 0; i < count; i++) {
                Line line = known.get((play.retry % count + i) % count);
                if (line.dead || tried.contains(line)) continue;
                if (!play.matchesSize(line)) continue;
                return line;
            }
            return null;
        }

        Line next(Playback play, Set<Line> tried) throws IOException {
            while (true) {
                FutureTask<List<Line>> lookup;
                synchronized (this) {
                    Line line = select(play, tried);
                    if (line != null || index == sources.size()) return line;
                    if (pending == null) pending = new FutureTask<>(this::resolve);
                    lookup = pending;
                }

                // A seek can use a known line while another request resolves the next one.
                lookup.run();
                List<Line> found;
                try {
                    found = lookup.get();
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                    throw new IOException(e);
                } catch (ExecutionException e) {
                    throw new IOException(e.getCause());
                }
                synchronized (this) {
                    if (pending != lookup) continue;
                    for (Line line : found) {
                        Uri uri = Uri.parse(line.url);
                        // The same Bilibili host and path can have a fresh signature on each call.
                        String key = FilmCatalogue.SITE_BILIBILI.equals(sources.get(index).site)
                            ? uri.getHost().toLowerCase(Locale.US) + uri.getEncodedPath() : line.url;
                        if (keys.add(key)) known.add(line);
                    }
                    if (biliCall == 0 || biliCall > HTML5_CALLS) {
                        index++;
                        biliCall = 0;
                    }
                    pending = null;
                }
            }
        }

        private List<Line> resolve() {
            FilmCatalogue.Source source = sources.get(index);
            try {
                if (FilmCatalogue.SITE_TANGDOU.equals(source.site)) {
                    return Collections.singletonList(resolver.tangdou(source.id));
                }
                if (biliCall == 0) {
                    cid = resolver.bilibiliCid(source);
                    if (cid <= 0) throw new IOException("Invalid Bilibili CID");
                }
                boolean html5 = biliCall++ < HTML5_CALLS;
                return resolver.bilibiliLines(source.id, cid, html5);
            } catch (IOException | JSONException e) {
                Log.w("LimberTV", source.site + " lookup failed: " + e.getClass().getSimpleName());
                return Collections.emptyList();
            }
        }
    }

    private Line tangdou(String id) throws IOException, JSONException {
        JSONObject data = api("https://api-h5.tangdou.com/mtangdou/video/play?vid=" + id);
        String url = data.getString("play_url");
        if (!id.equals(data.getString("vid")) || !isHttpsHost(url, ".tangdou.com")) {
            throw new IOException("Invalid Tangdou video");
        }
        return new Line(url, null, 0);
    }

    private long bilibiliCid(FilmCatalogue.Source source) throws IOException, JSONException {
        JSONObject data = api(BILIBILI_API + "web-interface/view?bvid=" + Uri.encode(source.id));
        JSONArray pages = data.optJSONArray("pages");
        if (pages == null && source.page == 1) return data.getLong("cid");
        for (int i = 0; pages != null && i < pages.length(); i++) {
            JSONObject page = pages.getJSONObject(i);
            if (page.optInt("page", i + 1) == source.page) return page.getLong("cid");
        }
        throw new IOException("Missing Bilibili page");
    }

    private List<Line> bilibiliLines(String id, long cid, boolean html5)
        throws IOException, JSONException {
        String query = html5 ? "platform=html5&high_quality=1&qn=80" : "fnval=1&qn=64";
        JSONObject data = api(BILIBILI_API + "player/playurl?bvid=" + Uri.encode(id)
            + "&cid=" + cid + "&" + query);
        JSONObject file = data.getJSONArray("durl").getJSONObject(0);
        String referer = html5 ? null : "https://www.bilibili.com/";
        long size = file.optLong("size", 0);
        List<Line> lines = new ArrayList<>();
        JSONArray backups = file.optJSONArray("backup_url");
        int count = backups == null ? 0 : backups.length();
        for (int i = 0; i <= count; i++) {
            String url = i == 0 ? file.optString("url") : backups.optString(i - 1);
            if (isHttpsHost(url, ".bilivideo.com")) lines.add(new Line(url, referer, size));
        }
        return lines;
    }

    private static boolean isHttpsHost(String value, String suffix) {
        try {
            URL url = new URL(value);
            return "https".equals(url.getProtocol()) && url.getUserInfo() == null
                && url.getHost().toLowerCase(Locale.US).endsWith(suffix);
        } catch (IOException invalid) {
            return false;
        }
    }

    private synchronized void throttle() throws IOException {
        long wait = nextApiCall - SystemClock.elapsedRealtime();
        try {
            if (wait > 0) Thread.sleep(wait);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IOException(e);
        }
        nextApiCall = SystemClock.elapsedRealtime() + 510;
    }

    private JSONObject api(String url) throws IOException, JSONException {
        HttpURLConnection conn = TlsSupport.openConnection(context, url);
        try {
            conn.setConnectTimeout(4000);
            conn.setReadTimeout(3500);
            conn.setRequestProperty("Accept", "application/json");
            if (url.startsWith(BILIBILI_API)) conn.setRequestProperty("User-Agent", USER_AGENT);
            throttle();
            if (conn.getResponseCode() != 200) throw new IOException("API request failed");
            try (InputStream in = conn.getInputStream()) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                int n;
                while ((n = in.read(buf)) >= 0) {
                    if (out.size() + n > 2 * 1024 * 1024) throw new IOException("API body too large");
                    out.write(buf, 0, n);
                }
                JSONObject json = new JSONObject(new String(out.toByteArray(), StandardCharsets.UTF_8));
                if (json.getInt("code") != 0) throw new IOException("API rejected request");
                return json.getJSONObject("data");
            }
        } finally {
            conn.disconnect();
        }
    }
}
