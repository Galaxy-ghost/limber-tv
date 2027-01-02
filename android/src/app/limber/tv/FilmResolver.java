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
import java.util.Objects;
import java.util.Set;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.FutureTask;

final class FilmResolver {
    private static final long CACHE_TTL_MS = 90L * 60 * 1000;
    private static final long REFRESH_COOLDOWN_MS = 1500;
    private static final int HTML5_CALLS = 3;
    private static final String BILIBILI_API = "https://api.bilibili.com/x/";
    static final String USER_AGENT =
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) "
            + "Chrome/120.0.0.0 Safari/537.36";

    static final class Line {
        final String url;
        final String referer;
        final String object;
        volatile long size;
        volatile boolean dead;

        Line(String url, String referer, long size, String object) {
            this.object = object;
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

    Playback playback(FilmCatalogue.Film film, String session, int retry) {
        synchronized (cache) {
            Lines lines = cache.get(film.id);
            long now = SystemClock.elapsedRealtime();
            Playback previous = lines == null ? null : lines.current;
            if (previous != null && !Objects.equals(previous.session, session)) previous = null;
            boolean same = previous != null && previous.retry == retry;
            if (lines == null || lines.expired || now - lines.created >= CACHE_TTL_MS
                || (!same && lines.exhausted() && (previous == null || now - lines.created >= REFRESH_COOLDOWN_MS))) {
                lines = new Lines(this, film.sources);
                cache.put(film.id, lines);
            }
            if (!same || previous.lines != lines) {
                lines.current = new Playback(lines, session, retry);
                if (previous != null) {
                    if (same) lines.current.renew(previous);
                    else lines.current.retryAfter(previous);
                }
            }
            return lines.current;
        }
    }

    // Chromium can request many ranges for the same URL, including after a dropped read.
    // Only a new page retry may change the rendition.
    static final class Playback {
        private final Lines lines;
        private final String session;
        private final int retry;
        private final Set<String> failedObjects = new HashSet<>();
        private volatile Line preferred;
        private String object;
        private String validator;
        private long total;
        volatile boolean stopped;

        Playback(Lines lines, String session, int retry) {
            this.lines = lines;
            this.session = session;
            this.retry = retry;
        }

        private void renew(Playback previous) {
            synchronized (previous) {
                failedObjects.addAll(previous.failedObjects);
                total = previous.total;
                object = previous.object;
                validator = previous.validator;
            }
        }

        private void retryAfter(Playback previous) {
            synchronized (previous) {
                failedObjects.addAll(previous.failedObjects);
                if (previous.object != null) failedObjects.add(previous.object);
            }
        }

        synchronized boolean matches(Line line) {
            return object == null || (object.equals(line.object)
                && (line.size <= 0 || total == line.size));
        }

        synchronized boolean accept(Line line, long length, String tag) {
            if (!matches(line) || (line.size > 0 && line.size != length)) return false;
            if (object != null && (total != length || (length <= 0 && preferred != line)
                || (validator != null && !validator.equals(tag)))) return false;
            total = length;
            object = line.object;
            validator = tag;
            preferred = line;
            return true;
        }

        boolean hasAlternative() {
            synchronized (lines) {
                for (Line candidate : lines.known) {
                    if (!candidate.dead && !matches(candidate)) return true;
                }
                return false;
            }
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
        int html5Lookups;
        boolean standard;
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
                if (keys.add(url)) known.add(new Line(url, null, 0, url));
            }
            Line fallback = null;
            for (Line line : known) {
                if (line.dead || tried.contains(line) || !play.matches(line)) continue;
                if (!play.failedObjects.contains(line.object)) return line;
                if (fallback == null || line == preferred) fallback = line;
            }
            return index == sources.size() ? fallback : null;
        }

        Line next(Playback play, Set<Line> tried) throws IOException {
            while (true) {
                FutureTask<List<Line>> lookup;
                synchronized (this) {
                    Line line = select(play, tried);
                    if (line != null || index == sources.size() || play.hasAlternative()) return line;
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
                    int before = known.size();
                    for (Line line : found) {
                        Uri uri = Uri.parse(line.url);
                        // The same Bilibili host and path can have a fresh signature on each call.
                        String key = FilmCatalogue.SITE_BILIBILI.equals(sources.get(index).site)
                            ? uri.getHost().toLowerCase(Locale.US) + uri.getEncodedPath() : line.url;
                        if (keys.add(key)) known.add(line);
                    }
                    if (cid <= 0 || standard) {
                        index++;
                        html5Lookups = 0;
                        standard = false;
                        cid = 0;
                    } else if (known.size() == before || html5Lookups >= HTML5_CALLS) {
                        standard = true;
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
                if (cid == 0) {
                    cid = resolver.bilibiliCid(source);
                    if (cid <= 0) throw new IOException("Invalid Bilibili CID");
                }
                if (!standard) html5Lookups++;
                return resolver.bilibiliLines(source.id, cid, !standard);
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
        return new Line(url, null, 0, url);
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
        JSONArray files = data.getJSONArray("durl");
        if (files.length() != 1) throw new IOException("Expected a single MP4");
        JSONObject file = files.getJSONObject(0);
        String referer = html5 ? null : "https://www.bilibili.com/";
        long size = file.getLong("size");
        if (size <= 0) throw new IOException("Missing MP4 length");
        List<Line> lines = new ArrayList<>();
        JSONArray backups = file.optJSONArray("backup_url");
        int count = backups == null ? 0 : backups.length();
        for (int i = 0; i <= count; i++) {
            String url = i == 0 ? file.optString("url") : backups.optString(i - 1);
            if (isHttpsHost(url, ".bilivideo.com")) {
                String object = id + "/" + cid + Uri.parse(url).getEncodedPath();
                lines.add(new Line(url, referer, size, object));
            }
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
