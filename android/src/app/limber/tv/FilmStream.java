package app.limber.tv;

import android.content.Context;
import android.os.SystemClock;
import android.util.Log;

import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.CancellationException;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.FutureTask;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

final class FilmStream extends InputStream {
    private static final Pattern CONTENT_RANGE =
        Pattern.compile("bytes (\\d+)-(\\d+)/(\\d+)", Pattern.CASE_INSENSITIVE);

    private static final long OUTAGE_MS = 10_000;

    private final Context context;
    private final FilmResolver.Playback playback;
    private final Set<FilmResolver.Line> tried = new HashSet<>();
    private volatile HttpURLConnection connection;
    private final CountDownLatch closing = new CountDownLatch(1);
    private volatile boolean closed;
    private volatile FutureTask<HttpURLConnection> reconnect;
    private FilmResolver.Line line;
    private InputStream body;
    private long position;
    private long end = -1;
    private long leadingSkip;

    FilmStream(Context context, FilmResolver.Playback playback) {
        this.context = context;
        this.playback = playback;
    }

    HttpURLConnection open(String range, boolean head) throws IOException {
        while (!closed) {
            FilmResolver.Line candidate = playback.next(tried);
            if (candidate == null || closed) break;
            tried.add(candidate);
            try {
                HttpURLConnection conn = connect(candidate, range, head);
                int status = conn.getResponseCode();
                if (closed) break;
                if (status == 416) {
                    // A shorter file reports its size here. Skip it on Chromium's range retries.
                    String header = conn.getHeaderField("Content-Range");
                    if (header != null && header.startsWith("bytes */")) {
                        candidate.size = Long.parseLong(header.substring(8).trim());
                    }
                    if (line != null || !playback.matches(candidate)) continue;
                    line = candidate;
                    return conn;
                }
                if (accept(candidate, conn, status, range, head)) return conn;
            } catch (IOException | NumberFormatException e) {
                if (!closed) candidate.dead = true;
            } finally {
                if (candidate != line && connection != null) connection.disconnect();
            }
        }
        throw new IOException("No matching film line at byte " + position);
    }

    private boolean accept(FilmResolver.Line candidate, HttpURLConnection conn, int status,
        String range, boolean head) throws IOException {
        String length = conn.getHeaderField("Content-Length");
        long start = 0;
        long total;
        long last;
        if (status == 206) {
            String header = conn.getHeaderField("Content-Range");
            Matcher match = CONTENT_RANGE.matcher(header == null ? "" : header.trim());
            if (!match.matches()) throw new IOException("Missing media range");
            start = Long.parseLong(match.group(1));
            last = Long.parseLong(match.group(2));
            total = Long.parseLong(match.group(3));
            long[] requested = range == null ? null : AssetServer.parseRange(range, total);
            if (requested == null || requested[0] != start || requested[1] != last
                || (length != null && Long.parseLong(length) != last - start + 1)) {
                throw new IOException("Wrong media range");
            }
        } else if (status == 200 && (range == null || "bytes=0-".equalsIgnoreCase(range.trim()))) {
            total = length == null ? -1 : Long.parseLong(length);
            last = total - 1;
        } else {
            throw new IOException("Media HTTP " + status);
        }
        String tag = conn.getHeaderField("ETag");
        if (tag == null || tag.startsWith("W/")) tag = conn.getHeaderField("Last-Modified");
        if (line != null && (status != 206 || start != position || last != end)) return false;
        InputStream input = head ? null : conn.getInputStream();
        if (closed || !playback.accept(candidate, total, tag)) return false;
        candidate.size = total;
        if (line == null) leadingSkip = start;
        line = candidate;
        body = input;
        position = start;
        end = last;
        return true;
    }

    private HttpURLConnection connect(FilmResolver.Line candidate, String range, boolean head)
        throws IOException {
        URL url = new URL(candidate.url);
        for (int hop = 0; hop <= 5 && !closed; hop++) {
            HttpURLConnection conn = TlsSupport.openConnection(context, url.toString());
            connection = conn;
            if (closed) break;
            conn.setConnectTimeout(4000);
            conn.setReadTimeout(3500);
            conn.setInstanceFollowRedirects(false);
            conn.setRequestMethod(head ? "HEAD" : "GET");
            conn.setRequestProperty("Accept-Encoding", "identity");
            conn.setRequestProperty("User-Agent", FilmResolver.USER_AGENT);
            if (candidate.referer != null) conn.setRequestProperty("Referer", candidate.referer);
            if (range != null) conn.setRequestProperty("Range", range);
            int code = conn.getResponseCode();
            if (code != 301 && code != 302 && code != 303 && code != 307 && code != 308) return conn;
            String location = conn.getHeaderField("Location");
            conn.disconnect();
            if (location == null) break;
            url = new URL(url, location);
            if (url.getUserInfo() != null
                || (!"https".equals(url.getProtocol()) && !"http".equals(url.getProtocol()))) break;
        }
        throw new IOException("Invalid media redirect");
    }

    @Override
    public int read() throws IOException {
        byte[] one = new byte[1];
        return read(one, 0, 1) < 0 ? -1 : one[0] & 255;
    }

    @Override
    public int read(byte[] b, int off, int len) throws IOException {
        if (len == 0) return 0;
        if (playback.stopped) return -1;
        leadingSkip = 0;
        if (end >= 0) {
            if (position > end) return -1;
            len = (int) Math.min(len, end - position + 1);
        }
        while (!closed) {
            try {
                int n = body.read(b, off, len);
                if (n > 0) {
                    position += n;
                    return n;
                }
                if (n < 0 && end < 0) return -1;
            } catch (IOException e) {
                if (closed) return -1;
            }
            if (closed) return -1;
            Log.w("LimberTV", "Film line stopped at byte " + position);
            line.dead = true;
            connection.disconnect();
            if (end < 0) throw new IOException("Unknown film length");
            if (!recover()) return -1;
        }
        return -1;
    }

    // The TV still plays what it has buffered while a short outage passes.
    private boolean recover() throws IOException {
        long deadline = SystemClock.elapsedRealtime() + OUTAGE_MS;
        for (long wait = 250; !closed && !playback.stopped; wait = Math.min(2 * wait, 2000)) {
            try {
                resume();
                return !closed;
            } catch (IOException e) {
                if (playback.hasAlternative() || SystemClock.elapsedRealtime() + wait >= deadline) break;
            }
            try {
                if (closing.await(wait, TimeUnit.MILLISECONDS)) return false;
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                throw new IOException(e);
            }
            playback.revive();
            tried.clear();
        }
        if (!closed) playback.stopped = true;
        return false;
    }

    // DNS and a shared API lookup cannot be interrupted by disconnecting the old media socket.
    private void resume() throws IOException {
        String range = "bytes=" + position + "-" + end;
        FutureTask<HttpURLConnection> task = new FutureTask<>(() -> open(range, false));
        reconnect = task;
        if (closed) return;
        new Thread(task, "Film reconnect").start();
        try {
            task.get();
        } catch (CancellationException closedStream) {
            return;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            close();
            throw new IOException(e);
        } catch (ExecutionException e) {
            throw new IOException(e.getCause());
        } finally {
            reconnect = null;
        }
    }

    @Override
    public long skip(long n) throws IOException {
        if (n <= 0 || closed) return 0;
        // WebView skips the leading offset even though a 206 already starts there.
        long virtual = Math.min(n, leadingSkip);
        leadingSkip -= virtual;
        return virtual == n ? n : virtual + super.skip(n - virtual);
    }

    @Override
    public void close() {
        closed = true;
        closing.countDown();
        FutureTask<HttpURLConnection> task = reconnect;
        if (task != null) task.cancel(false);
        HttpURLConnection conn = connection;
        if (conn != null) conn.disconnect();
    }
}
