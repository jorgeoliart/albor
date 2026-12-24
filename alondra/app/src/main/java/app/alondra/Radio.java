package app.alondra;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;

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
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Emisoras del directorio abierto Radio Browser (radio-browser.info). Solo usa emisoras con conexión segura. */
final class Radio {
    interface Result<T> { void done(T value, String error); }

    static final class Country {
        final String code, name;
        final int stations;
        Country(String code, String name, int stations) { this.code = code; this.name = name; this.stations = stations; }
    }

    private static final Locale ES = new Locale("es");
    private static final String[] SERVERS = {"https://all.api.radio-browser.info", "https://de1.api.radio-browser.info", "https://fi1.api.radio-browser.info"};
    private static final int LIMIT = 4 * 1024 * 1024;

    private final ExecutorService net = Executors.newSingleThreadExecutor();
    private final Handler main = new Handler(Looper.getMainLooper());
    private final SharedPreferences saved;

    Radio(Context c) { saved = c.getSharedPreferences("radio", Context.MODE_PRIVATE); }

    void close() { net.shutdownNow(); }

    String country() { return saved.getString("pais", "PE"); }
    void setCountry(String code) { saved.edit().putString("pais", code).apply(); }

    static String countryName(String code) { return new Locale("", code).getDisplayCountry(ES); }

    void byCountry(String code, Result<List<Track>> r) { stations("&countrycode=" + Uri.encode(code), 150, r); }
    void world(Result<List<Track>> r) { stations("", 100, r); }
    void search(String text, Result<List<Track>> r) { stations("&name=" + Uri.encode(text), 100, r); }

    private void stations(String filter, int limit, Result<List<Track>> r) {
        ask(() -> {
            JSONArray a = new JSONArray(get("/json/stations/search?hidebroken=true&is_https=true&order=clickcount&reverse=true&limit=" + limit + filter));
            List<Track> out = new ArrayList<>();
            Set<String> seen = new HashSet<>();
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.getJSONObject(i);
                String url = o.optString("url_resolved", "");
                url = direct(url);
                if (!url.startsWith("https://") || !seen.add(url)) continue;
                String code = o.optString("countrycode", ""), codec = o.optString("codec", "");
                int rate = o.optInt("bitrate");
                String place = code.isEmpty() ? "Internet" : countryName(code);
                String detail = (codec.isEmpty() || codec.equals("UNKNOWN") ? "" : codec) + (rate > 0 ? (codec.isEmpty() || codec.equals("UNKNOWN") ? "" : " · ") + rate + " kbps" : "");
                out.add(Track.station(o.getString("stationuuid"), o.optString("name", "Emisora").trim().replaceAll("\\s+", " "), place, detail, url));
            }
            return out;
        }, r);
    }

    /** Android 10 no abre las listas HLS de este proveedor (varias radios peruanas); su canal directo sí. */
    static String direct(String url) {
        return url.replaceFirst("^(https://mdstrm\\.com/audio/[0-9a-f]+)/live\\.m3u8.*$", "$1/icecast.audio");
    }

    void countries(Result<List<Country>> r) {
        ask(() -> {
            JSONArray a = new JSONArray(get("/json/countries?hidebroken=true"));
            List<Country> out = new ArrayList<>();
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.getJSONObject(i);
                String code = o.optString("iso_3166_1", "");
                if (code.length() == 2) out.add(new Country(code, countryName(code), o.optInt("stationcount")));
            }
            java.text.Collator order = java.text.Collator.getInstance(ES);
            out.sort((x, y) -> order.compare(x.name, y.name));
            return out;
        }, r);
    }

    private interface Job<T> { T run() throws IOException, JSONException; }

    private <T> void ask(Job<T> job, Result<T> r) {
        net.execute(() -> {
            T value = null;
            String error = null;
            try { value = job.run(); }
            catch (IOException e) { error = "No hay conexión con el directorio de emisoras."; }
            catch (JSONException | RuntimeException e) { error = "El directorio de emisoras respondió algo inesperado."; }
            T v = value;
            String e = error;
            main.post(() -> r.done(v, e));
        });
    }

    private static String get(String path) throws IOException {
        IOException last = null;
        for (String server : SERVERS) {
            HttpURLConnection c = null;
            try {
                c = (HttpURLConnection) new URL(server + path).openConnection();
                c.setConnectTimeout(8000);
                c.setReadTimeout(15000);
                c.setRequestProperty("User-Agent", "Alondra/0.2");
                if (c.getResponseCode() != 200) throw new IOException("HTTP " + c.getResponseCode());
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] b = new byte[16384];
                try (InputStream in = c.getInputStream()) {
                    for (int n; (n = in.read(b)) > 0; ) {
                        out.write(b, 0, n);
                        if (out.size() > LIMIT) throw new IOException("respuesta demasiado grande");
                    }
                }
                return new String(out.toByteArray(), StandardCharsets.UTF_8);
            } catch (IOException e) {
                last = e;
            } finally {
                if (c != null) c.disconnect();
            }
        }
        throw last;
    }

    // ---- Favoritas: se guardan solo en el teléfono ----

    List<Track> favorites() {
        List<Track> out = new ArrayList<>();
        try {
            JSONArray a = new JSONArray(saved.getString("favoritas", "[]"));
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.getJSONObject(i);
                out.add(Track.station(o.getString("id"), o.getString("n"), o.getString("p"), o.getString("d"), o.getString("u")));
            }
        } catch (JSONException ignored) {
            // Lista dañada: se muestra vacía y la próxima favorita la reescribe.
        }
        return out;
    }

    boolean isFavorite(Track t) {
        for (Track f : favorites()) if (f.station.equals(t.station)) return true;
        return false;
    }

    boolean toggleFavorite(Track t) {
        List<Track> all = favorites();
        boolean removed = all.removeIf(f -> f.station.equals(t.station));
        if (!removed) all.add(0, t);
        JSONArray a = new JSONArray();
        try {
            for (Track f : all) a.put(new JSONObject().put("id", f.station).put("n", f.title).put("p", f.artist).put("d", f.album).put("u", f.stream));
        } catch (JSONException e) {
            return !removed;
        }
        saved.edit().putString("favoritas", a.toString()).apply();
        return !removed;
    }
}
