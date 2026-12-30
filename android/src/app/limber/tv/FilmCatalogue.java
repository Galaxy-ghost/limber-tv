package app.limber.tv;

import android.content.Context;
import android.content.res.AssetManager;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkInfo;
import android.net.Uri;
import android.os.Build;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

final class FilmCatalogue {
    private static final String TAG = "LimberTV";
    private static final String CATALOGUE_ASSET = "www/films.json";
    private static final String SHELF_CINEMA = "cinema";
    private static final byte[] EMPTY_JSON = "{\"shelves\":[]}".getBytes(StandardCharsets.UTF_8);

    static final String SITE_BILIBILI = "bilibili";
    static final String SITE_TANGDOU = "tangdou";
    static final String SITE_URL = "url";

    static final class Source {
        final String site;
        final String id;
        final int page;
        final String url;

        Source(String site, String id, int page, String url) {
            this.site = site;
            this.id = id;
            this.page = page;
            this.url = url;
        }
    }

    static final class Film {
        final String id;
        final String title;
        final int seconds;
        final List<Source> sources;

        Film(String id, String title, int seconds, List<Source> sources) {
            this.id = id;
            this.title = title;
            this.seconds = seconds;
            this.sources = sources;
        }
    }

    private final Map<String, Film> byId;
    private final byte[] onlineJson;

    private FilmCatalogue(Map<String, Film> byId, byte[] onlineJson) {
        this.byId = byId;
        this.onlineJson = onlineJson;
    }

    static FilmCatalogue load(AssetManager assets) {
        String raw;
        try (InputStream in = assets.open(CATALOGUE_ASSET)) {
            raw = new String(readAll(in), StandardCharsets.UTF_8);
        } catch (IOException missing) {
            return new FilmCatalogue(Collections.<String, Film>emptyMap(), EMPTY_JSON);
        }
        return parse(raw);
    }

    static FilmCatalogue parse(String raw) {
        Map<String, Film> byId = new HashMap<>();
        JSONArray outShelves = new JSONArray();
        try {
            JSONObject root = new JSONObject(raw);
            JSONArray shelves = root.optJSONArray("shelves");
            if (shelves != null) {
                for (int i = 0; i < shelves.length(); i++) {
                    JSONObject shelfObj = shelves.optJSONObject(i);
                    if (shelfObj == null) {
                        continue;
                    }
                    String shelfId = trimOrEmpty(shelfObj.optString("id", ""));
                    if (shelfId.isEmpty() || SHELF_CINEMA.equalsIgnoreCase(shelfId)) {
                        continue;
                    }
                    JSONArray filmsArr = shelfObj.optJSONArray("films");
                    if (filmsArr == null || filmsArr.length() == 0) {
                        continue;
                    }
                    JSONArray outFilms = new JSONArray();
                    for (int j = 0; j < filmsArr.length(); j++) {
                        Film film = parseFilm(filmsArr.optJSONObject(j));
                        if (film == null) {
                            continue;
                        }
                        if (!byId.containsKey(film.id)) {
                            byId.put(film.id, film);
                        }
                        JSONObject item = new JSONObject();
                        item.put("id", film.id);
                        item.put("title", film.title);
                        item.put("seconds", film.seconds);
                        item.put("url", "/films/" + film.id);
                        item.put("cover", "/covers/" + film.id + ".webp");
                        outFilms.put(item);
                    }
                    if (outFilms.length() > 0) {
                        JSONObject outShelf = new JSONObject();
                        outShelf.put("id", shelfId);
                        outShelf.put("films", outFilms);
                        outShelves.put(outShelf);
                    }
                }
            }
            JSONObject payload = new JSONObject();
            payload.put("shelves", outShelves);
            byte[] jsonBytes = payload.toString().getBytes(StandardCharsets.UTF_8);
            return new FilmCatalogue(Collections.unmodifiableMap(byId), jsonBytes);
        } catch (JSONException badJson) {
            Log.w(TAG, "Ignoring malformed films.json", badJson);
            return new FilmCatalogue(Collections.<String, Film>emptyMap(), EMPTY_JSON);
        }
    }

    byte[] apiResponse(Context context) {
        if (byId.isEmpty() || !isOnline(context)) {
            return EMPTY_JSON;
        }
        return onlineJson;
    }

    Film find(String id) {
        return id == null ? null : byId.get(id);
    }

    static boolean isOnline(Context context) {
        if (context == null) {
            return false;
        }
        ConnectivityManager cm = (ConnectivityManager)
            context.getSystemService(Context.CONNECTIVITY_SERVICE);
        if (cm == null) {
            return false;
        }
        try {
            if (Build.VERSION.SDK_INT >= 23) {
                Network active = cm.getActiveNetwork();
                if (active == null) {
                    return false;
                }
                NetworkCapabilities caps = cm.getNetworkCapabilities(active);
                if (caps == null || !caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)) {
                    return false;
                }
                if (Build.VERSION.SDK_INT >= 28
                    && !caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_SUSPENDED)) {
                    return false;
                }
                return true;
            }
            @SuppressWarnings("deprecation")
            NetworkInfo info = cm.getActiveNetworkInfo();
            return info != null && info.isConnected();
        } catch (SecurityException denied) {
            Log.w(TAG, "Connectivity check denied", denied);
            return false;
        }
    }

    private static Film parseFilm(JSONObject obj) {
        if (obj == null) {
            return null;
        }
        String id = trimOrEmpty(obj.optString("id", ""));
        String title = trimOrEmpty(obj.optString("title", ""));
        if (!isSafeId(id) || title.isEmpty()) {
            return null;
        }
        int seconds = Math.max(0, obj.optInt("seconds", 0));
        JSONArray sourcesArr = obj.optJSONArray("sources");
        if (sourcesArr == null || sourcesArr.length() == 0) {
            return null;
        }
        List<Source> sources = new ArrayList<>();
        for (int i = 0; i < sourcesArr.length(); i++) {
            Source source = parseSource(sourcesArr.optJSONObject(i));
            if (source != null) {
                sources.add(source);
            }
        }
        if (sources.isEmpty()) {
            return null;
        }
        return new Film(id, title, seconds, Collections.unmodifiableList(sources));
    }

    private static Source parseSource(JSONObject obj) {
        if (obj == null) {
            return null;
        }
        String site = trimOrEmpty(obj.optString("site", "")).toLowerCase(Locale.US);
        if (SITE_BILIBILI.equals(site)) {
            String bvid = trimOrEmpty(obj.optString("id", ""));
            if (!isSafeId(bvid)) {
                return null;
            }
            int page = Math.max(1, obj.optInt("page", 1));
            return new Source(SITE_BILIBILI, bvid, page, "");
        }
        if (SITE_TANGDOU.equals(site)) {
            String vid = obj.optString("id", "");
            return vid.matches("[0-9]+") ? new Source(site, vid, 1, "") : null;
        }
        if (SITE_URL.equals(site)) {
            String url = trimOrEmpty(obj.optString("url", ""));
            if (!isHttpUrl(url)) {
                return null;
            }
            return new Source(SITE_URL, "", 1, url);
        }
        return null;
    }

    static boolean isSafeId(String value) {
        if (value == null || value.isEmpty() || value.length() > 128) {
            return false;
        }
        if (".".equals(value) || "..".equals(value)) {
            return false;
        }
        for (int i = 0; i < value.length(); i++) {
            char c = value.charAt(i);
            boolean ok = (c >= 'a' && c <= 'z')
                || (c >= 'A' && c <= 'Z')
                || (c >= '0' && c <= '9')
                || c == '-' || c == '_' || c == '.';
            if (!ok) {
                return false;
            }
        }
        return true;
    }

    private static boolean isHttpUrl(String value) {
        if (value.isEmpty()) {
            return false;
        }
        Uri uri = Uri.parse(value);
        String scheme = uri.getScheme();
        String host = uri.getHost();
        return ("http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme))
            && host != null && !host.isEmpty();
    }

    private static String trimOrEmpty(String value) {
        return value == null ? "" : value.trim();
    }

    private static byte[] readAll(InputStream in) throws IOException {
        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) >= 0) {
                out.write(buf, 0, n);
            }
            return out.toByteArray();
        }
    }
}
