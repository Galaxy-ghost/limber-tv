package app.limber.tv;

import android.content.Context;
import android.util.Log;

import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.Socket;
import java.net.URL;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import java.security.cert.Certificate;
import java.security.cert.CertificateException;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.List;

import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.SSLSocketFactory;
import javax.net.ssl.TrustManager;
import javax.net.ssl.TrustManagerFactory;
import javax.net.ssl.X509TrustManager;

/**
 * Augments the platform CA store with modern standard root certificates for older Android TVs
 * (API 21+) and ensures TLS 1.2+ is enabled without weakening certificate or hostname checks.
 */
final class TlsSupport {
    private static final String TAG = "LimberTV";

    private static SSLSocketFactory cachedFactory;
    private static boolean initialized;

    private TlsSupport() {}

    static HttpURLConnection openConnection(Context context, String url) throws IOException {
        HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection();
        if (conn instanceof HttpsURLConnection) {
            SSLSocketFactory factory = getSocketFactory(context);
            if (factory != null) {
                ((HttpsURLConnection) conn).setSSLSocketFactory(factory);
            }
        }
        return conn;
    }

    private static synchronized SSLSocketFactory getSocketFactory(Context context) {
        if (initialized) {
            return cachedFactory;
        }
        initialized = true;
        try {
            X509TrustManager systemTm = createTrustManager(null);
            X509TrustManager extraTm = createExtraTrustManager(context);
            X509TrustManager combined = extraTm != null
                ? new CompositeTrustManager(systemTm, extraTm)
                : systemTm;

            SSLContext sslContext = SSLContext.getInstance("TLS");
            sslContext.init(null, new TrustManager[]{combined}, null);
            cachedFactory = new Tls12SocketFactory(sslContext.getSocketFactory());
        } catch (GeneralSecurityException | IOException e) {
            Log.w(TAG, "Failed to initialize augmented TLS trust store; using platform default", e);
            cachedFactory = null;
        }
        return cachedFactory;
    }

    private static X509TrustManager createExtraTrustManager(Context context)
        throws GeneralSecurityException, IOException {
        KeyStore keyStore = KeyStore.getInstance(KeyStore.getDefaultType());
        keyStore.load(null, null);

        CertificateFactory cf = CertificateFactory.getInstance("X.509");
        int count = 0;
        try (InputStream in = context.getResources().openRawResource(R.raw.extra_roots)) {
            Collection<? extends Certificate> certs = cf.generateCertificates(in);
            for (Certificate cert : certs) {
                keyStore.setCertificateEntry("root_" + count++, cert);
            }
        }
        if (count == 0) {
            return null;
        }
        return createTrustManager(keyStore);
    }

    private static X509TrustManager createTrustManager(KeyStore keyStore)
        throws GeneralSecurityException {
        TrustManagerFactory tmf = TrustManagerFactory.getInstance(
            TrustManagerFactory.getDefaultAlgorithm()
        );
        tmf.init(keyStore);
        for (TrustManager tm : tmf.getTrustManagers()) {
            if (tm instanceof X509TrustManager) {
                return (X509TrustManager) tm;
            }
        }
        throw new GeneralSecurityException("No X509TrustManager available");
    }

    private static final class CompositeTrustManager implements X509TrustManager {
        private final X509TrustManager primary;
        private final X509TrustManager secondary;
        private final X509Certificate[] issuers;

        CompositeTrustManager(X509TrustManager primary, X509TrustManager secondary) {
            this.primary = primary;
            this.secondary = secondary;
            List<X509Certificate> all = new ArrayList<>();
            all.addAll(Arrays.asList(primary.getAcceptedIssuers()));
            all.addAll(Arrays.asList(secondary.getAcceptedIssuers()));
            this.issuers = all.toArray(new X509Certificate[0]);
        }

        @Override
        public void checkClientTrusted(X509Certificate[] chain, String authType)
            throws CertificateException {
            try {
                primary.checkClientTrusted(chain, authType);
            } catch (CertificateException primaryFailure) {
                secondary.checkClientTrusted(chain, authType);
            }
        }

        @Override
        public void checkServerTrusted(X509Certificate[] chain, String authType)
            throws CertificateException {
            try {
                primary.checkServerTrusted(chain, authType);
            } catch (CertificateException primaryFailure) {
                secondary.checkServerTrusted(chain, authType);
            }
        }

        @Override
        public X509Certificate[] getAcceptedIssuers() {
            return issuers.clone();
        }
    }

    private static final class Tls12SocketFactory extends SSLSocketFactory {
        private final SSLSocketFactory delegate;

        Tls12SocketFactory(SSLSocketFactory delegate) {
            this.delegate = delegate;
        }

        @Override
        public String[] getDefaultCipherSuites() {
            return delegate.getDefaultCipherSuites();
        }

        @Override
        public String[] getSupportedCipherSuites() {
            return delegate.getSupportedCipherSuites();
        }

        @Override
        public Socket createSocket(Socket s, String host, int port, boolean autoClose)
            throws IOException {
            return enableModernTls(delegate.createSocket(s, host, port, autoClose));
        }

        @Override
        public Socket createSocket(String host, int port) throws IOException {
            return enableModernTls(delegate.createSocket(host, port));
        }

        @Override
        public Socket createSocket(String host, int port, InetAddress localHost, int localPort)
            throws IOException {
            return enableModernTls(delegate.createSocket(host, port, localHost, localPort));
        }

        @Override
        public Socket createSocket(InetAddress host, int port) throws IOException {
            return enableModernTls(delegate.createSocket(host, port));
        }

        @Override
        public Socket createSocket(
            InetAddress address, int port, InetAddress localAddress, int localPort
        ) throws IOException {
            return enableModernTls(delegate.createSocket(address, port, localAddress, localPort));
        }

        private static Socket enableModernTls(Socket socket) {
            if (!(socket instanceof SSLSocket)) {
                return socket;
            }
            SSLSocket ssl = (SSLSocket) socket;
            String[] supported = ssl.getSupportedProtocols();
            if (supported == null) {
                return socket;
            }
            List<String> enabled = new ArrayList<>();
            for (String proto : supported) {
                if ("TLSv1.3".equals(proto) || "TLSv1.2".equals(proto)) {
                    enabled.add(proto);
                }
            }
            if (!enabled.isEmpty()) {
                ssl.setEnabledProtocols(enabled.toArray(new String[0]));
            }
            return socket;
        }
    }
}
