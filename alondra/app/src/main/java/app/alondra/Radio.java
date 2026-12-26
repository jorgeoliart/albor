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
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

/** Emisoras del directorio abierto Radio Browser (radio-browser.info). Solo usa emisoras con conexión segura. */
final class Radio {
    interface Result<T> { void done(T value, String error); }

    /** Una opción de las listas de género, país o zona. */
    static final class Choice {
        final String key, label, detail;
        Choice(String key, String label, String detail) { this.key = key; this.label = label; this.detail = detail; }
    }

    /** Nombre visible y etiquetas del directorio que le corresponden. */
    private static final String[][] GENRES = {{"Reggae", "reggae"}, {"Rock", "rock"}, {"Pop", "pop"}, {"Jazz", "jazz"}, {"Blues", "blues"},
            {"Salsa", "salsa"}, {"Cumbia", "cumbia"}, {"Clásica", "classical", "clasica"}, {"Electrónica", "electronic", "house"},
            {"Hip hop", "hip hop", "hiphop", "rap"}, {"Metal", "metal"}, {"Alternativa e indie", "alternative", "indie"},
            {"Folk y folclore", "folk", "folclore"}, {"Soul y funk", "soul", "funk"}, {"Bossa y samba", "bossa nova", "samba"},
            {"Tango", "tango"}, {"Flamenco", "flamenco"}, {"Baladas", "baladas", "ballads"}, {"Años 80", "80s", "1980s"}, {"Años 90", "90s", "1990s"},
            {"Ambiental", "ambient", "chillout"}, {"Noticias", "news", "noticias"}};

    private static final String[] SERVERS = {"https://all.api.radio-browser.info", "https://de1.api.radio-browser.info", "https://fi1.api.radio-browser.info"};
    private static final int LIMIT = 4 * 1024 * 1024;

    private final ExecutorService net = Executors.newFixedThreadPool(3), lines = Executors.newFixedThreadPool(4);
    private final Handler main = new Handler(Looper.getMainLooper());
    private final SharedPreferences saved;

    private final File store;
    private final Journal journal;
    private final Fixes approved;

    Radio(Context c) { approved = new Fixes(asset(c)); journal = new Journal(c); store = new File(c.getCacheDir(), "emisoras"); saved = c.getSharedPreferences("radio", Context.MODE_PRIVATE); }

    private static String asset(Context c) {
        try (InputStream in = c.getAssets().open("correcciones.txt")) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] b = new byte[4096];
            for (int n; (n = in.read(b)) > 0; ) out.write(b, 0, n);
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            return "";
        }
    }

    void close() { net.shutdownNow(); lines.shutdownNow(); }

    String country() { return saved.getString("pais", "PE"); }
    void setCountry(String code) { saved.edit().putString("pais", code).apply(); }

    String genre() { return saved.getString("genero", ""); }
    void setGenre(String g) { saved.edit().putString("genero", g).apply(); }
    String zone() { return saved.getString("zona", ""); }
    void setZone(String z) { saved.edit().putString("zona", z).apply(); }

    static List<Choice> genres() {
        List<Choice> out = new ArrayList<>();
        out.add(new Choice("", L.t("Todos los géneros"), ""));
        for (String[] g : GENRES) out.add(new Choice(g[0], L.t(g[0]), ""));
        return out;
    }

    static List<Choice> zones() {
        List<Choice> out = new ArrayList<>();
        out.add(new Choice("", L.t("Todos los Andes"), L.t("música andina")));
        for (Andes.Zone z : Andes.ZONES) out.add(new Choice(z.name, z.name, ""));
        return out;
    }

    static String countryName(String code) { return new Locale("", code).getDisplayCountry(L.locale()); }

    /** Género y país se combinan; vacío significa «todos». */
    void explore(String genre, String country, Result<List<Track>> r) {
        String place = country.isEmpty() ? "" : "&countrycode=" + Uri.encode(country);
        ask(() -> tracks(genre.isEmpty() ? stations(java.util.Collections.singletonList(place), 100) : byTags(tags(Andes.plain(genre)), place)), r);
    }

    /** El directorio busca por trozos («reggae» trae «reggaeton»): aquí se exige la palabra completa y van primero las especializadas. */
    private List<JSONObject> byTags(List<String> tags, String place) throws IOException, JSONException {
        List<String> filters = new ArrayList<>();
        for (String t : tags) filters.add("&tag=" + Uri.encode(t) + place);
        return Andes.special(stations(filters, 120), tags, o -> o.optString("name", ""), o -> o.optString("tags", ""));
    }

    /** Sin zona: música andina de todo el Perú. Con zona: todas sus emisoras, primero las de música andina. */
    void andean(String zone, Result<List<Track>> r) {
        ask(() -> andean(zone), r);
    }

    private List<Track> andean(String zone) throws IOException, JSONException {
        List<Track> first = new ArrayList<>(), others = new ArrayList<>();
        for (JSONObject o : stations(java.util.Collections.singletonList("&countrycode=PE"), 1000)) {
            String name = o.optString("name", ""), tags = o.optString("tags", "");
            Andes.Zone z = Andes.zone(name, o.optString("state", ""), tags, o.optDouble("geo_lat"), o.optDouble("geo_long"));
            boolean music = Andes.music(name, tags, o.optString("language", ""));
            if (zone.isEmpty() ? !music : z == null || !z.name.equals(zone)) continue;
            String place = z == null ? countryName("PE") : z.name + ", " + countryName("PE"), sound = sound(o);
            (music ? first : others).add(track(o, place, music ? L.t("Andina") + (sound.isEmpty() ? "" : " · " + sound) : sound));
        }
        first.addAll(others);
        return first;
    }

    /** Busca por nombre, género, región o país; también «reggae jamaica» o «rock reino unido». */
    void search(String text, Result<List<Track>> r) {
        ask(() -> {
            String plain = Andes.plain(text).replaceAll("\\s+", " ").trim();
            List<Track> out = new ArrayList<>();
            Andes.Zone zone = Andes.named(plain);
            if (zone != null) out.addAll(andean(zone.name));
            List<String> filters = new ArrayList<>();
            List<JSONObject> found = new ArrayList<>();
            for (String code : Locale.getISOCountries()) {
                String country = Andes.plain(countryName(code));
                if (country.length() < 4 && !plain.equals(country)) continue;
                String rest = plain.equals(country) ? "" : plain.endsWith(" " + country) ? plain.substring(0, plain.length() - country.length())
                        : plain.startsWith(country + " ") ? plain.substring(country.length()) : null;
                if (rest == null) continue;
                rest = rest.replaceAll("\\b(de|en|del|la|el|in|of|the|du|des|em|da|do|di)\\b", " ").replaceAll("\\s+", " ").trim();
                String place = "&countrycode=" + code;
                if (rest.isEmpty()) filters.add(place);
                else {
                    found.addAll(byTags(tags(rest), place));
                    filters.add("&name=" + Uri.encode(rest) + place);
                }
                break;
            }
            filters.add("&name=" + Uri.encode(text));
            if (found.isEmpty()) found.addAll(byTags(tags(plain), ""));
            filters.add("&state=" + Uri.encode(text));
            Set<String> seen = new HashSet<>();
            for (Track t : out) seen.add(t.stream);
            found.addAll(stations(filters, 60));
            for (Track t : tracks(found)) if (seen.add(t.stream)) out.add(t);
            return out;
        }, r);
    }

    private static List<String> tags(String plain) {
        for (String[] g : GENRES) if (Andes.plain(g[0]).equals(plain) || Andes.plain(L.t(g[0])).equals(plain)) return java.util.Arrays.asList(g).subList(1, g.length);
        return java.util.Collections.singletonList(plain);
    }

    private static String sound(JSONObject o) {
        String codec = o.optString("codec", "");
        int rate = o.optInt("bitrate");
        if (codec.equals("UNKNOWN")) codec = "";
        return codec + (rate > 0 ? (codec.isEmpty() ? "" : " · ") + rate + " kbps" : "");
    }

    private Track track(JSONObject o, String place, String detail) throws JSONException {
        return Track.station(o.getString("stationuuid"), o.optString("name", L.t("Emisora")).trim().replaceAll("\\s+", " "), place, detail, direct(o.getString("url_resolved")),
                String.join(",", approved.apply(o.optString("stationuuid"), Compass.of(o.optString("name", ""), o.optString("tags", ""), o.optString("countrycode", "")))), o.optString("countrycode", ""));
    }

    private List<Track> tracks(List<JSONObject> found) throws JSONException {
        List<Track> out = new ArrayList<>();
        for (JSONObject o : found) {
            String code = o.optString("countrycode", ""), state = o.optString("state", "").trim();
            String country = code.isEmpty() ? "Internet" : countryName(code);
            out.add(track(o, state.isEmpty() || state.length() > 24 || state.equalsIgnoreCase(country) ? country : state + ", " + country, sound(o)));
        }
        return out;
    }

    /** Hace las consultas a la vez y junta los resultados, sin repetir, en el orden de las consultas y por popularidad. */
    private List<JSONObject> stations(List<String> filters, int limit) throws IOException, JSONException {
        List<Future<String>> asked = new ArrayList<>();
        for (String f : new java.util.LinkedHashSet<>(filters))
            asked.add(lines.submit(() -> remembered("/json/stations/search?hidebroken=true&is_https=true&order=clickcount&reverse=true&limit=" + limit + f)));
        List<String> texts = new ArrayList<>();
        IOException problem = null;
        int answered = 0;
        for (Future<String> f : asked) {
            try { texts.add(f.get()); answered++; }
            catch (java.util.concurrent.ExecutionException e) { problem = new IOException(e.getCause()); continue; }
            catch (InterruptedException e) { throw new IOException(e); }
        }
        if (answered == 0 && problem != null) throw problem;
        return unique(texts);
    }

    private static List<JSONObject> unique(List<String> texts) throws JSONException {
        List<JSONObject> out = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (String text : texts) {
            JSONArray a = new JSONArray(text);
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.getJSONObject(i);
                String url = direct(o.optString("url_resolved", ""));
                if (url.startsWith("https://") && seen.add(url)) out.add(o);
            }
        }
        return out;
    }

    /** Cada respuesta se guarda un día en el teléfono; sin conexión sirve la última copia. */
    private String remembered(String path) throws IOException {
        File f = new File(store, Integer.toHexString(path.hashCode()) + "-" + path.length() + ".json");
        long age = System.currentTimeMillis() - f.lastModified();
        if (f.exists() && age >= 0 && age < 86400000L) return read(f);
        try {
            String text = get(path);
            new JSONArray(text);
            keep(f, text);
            return text;
        } catch (IOException | JSONException e) {
            if (f.exists()) return read(f);
            throw new IOException(e);
        }
    }

    private static String read(File f) throws IOException { return new String(Files.readAllBytes(f.toPath()), StandardCharsets.UTF_8); }

    private void keep(File f, String text) {
        try {
            File[] old = store.listFiles();
            if (old != null && old.length >= 40) {
                java.util.Arrays.sort(old, java.util.Comparator.comparingLong(File::lastModified));
                for (int i = 0; i < 10; i++) Files.deleteIfExists(old[i].toPath());
            }
            Files.createDirectories(store.toPath());
            File part = File.createTempFile("parte", null, store);
            Files.write(part.toPath(), text.getBytes(StandardCharsets.UTF_8));
            Files.move(part.toPath(), f.toPath(), java.nio.file.StandardCopyOption.REPLACE_EXISTING);
        } catch (IOException e) {
            android.util.Log.w("Alondra", "No se pudo guardar la lista de emisoras", e);
        }
    }

    /** Android 10 no abre las listas HLS de este proveedor (varias radios peruanas); su canal directo sí. */
    static String direct(String url) {
        return url.replaceFirst("^(https://mdstrm\\.com/audio/[0-9a-f]+)/live\\.m3u8.*$", "$1/icecast.audio");
    }

    void countries(Result<List<Choice>> r) {
        ask(() -> {
            JSONArray a = new JSONArray(remembered("/json/countries?hidebroken=true"));
            List<Choice> out = new ArrayList<>();
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.getJSONObject(i);
                String code = o.optString("iso_3166_1", "");
                if (code.length() == 2) out.add(new Choice(code, countryName(code), o.optInt("stationcount") == 1 ? L.t("1 emisora") : L.t("{0} emisoras", o.optInt("stationcount"))));
            }
            java.text.Collator order = java.text.Collator.getInstance(L.locale());
            out.sort((x, y) -> x.key.equals("PE") != y.key.equals("PE") ? (x.key.equals("PE") ? -1 : 1) : order.compare(x.label, y.label));
            out.add(0, new Choice("", L.t("Todo el mundo"), ""));
            return out;
        }, r);
    }

    private interface Job<T> { T run() throws IOException, JSONException; }

    private <T> void ask(Job<T> job, Result<T> r) {
        net.execute(() -> {
            T value = null;
            String error = null;
            try { value = job.run(); }
            catch (IOException e) { error = L.t("No hay conexión con el directorio de emisoras."); }
            catch (JSONException | RuntimeException e) { error = L.t("El directorio de emisoras respondió algo inesperado."); }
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
                c.setRequestProperty("User-Agent", "Alondra/0.7");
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
                out.add(Track.station(o.getString("id"), o.getString("n"), place(o.getString("p"), o.optString("c")), o.getString("d"), o.getString("u"), o.optString("g"), o.optString("c")));
            }
        } catch (JSONException ignored) {
            // Lista dañada: se muestra vacía y la próxima favorita la reescribe.
        }
        return out;
    }

    /** El país se vuelve a escribir en el idioma de ahora. */
    private static String place(String saved, String country) {
        return country.isEmpty() ? saved : saved.substring(0, saved.lastIndexOf(", ") < 0 ? 0 : saved.lastIndexOf(", ") + 2) + countryName(country);
    }

    boolean isFavorite(Track t) {
        for (Track f : favorites()) if (f.station.equals(t.station)) return true;
        return false;
    }

    synchronized boolean toggleFavorite(Track t) {
        List<Track> all = favorites();
        boolean removed = all.removeIf(f -> f.station.equals(t.station));
        if (!removed) all.add(0, t);
        keepFavorites(all);
        return !removed;
    }

    private void keepFavorites(List<Track> all) {
        JSONArray a = new JSONArray();
        try {
            for (Track f : all) a.put(new JSONObject().put("id", f.station).put("n", f.title).put("p", f.artist).put("d", f.album).put("u", f.stream)
                    .put("g", f.genres).put("c", f.country));
        } catch (JSONException e) {
            return;
        }
        saved.edit().putString("favoritas", a.toString()).apply();
    }

    // ---- «Sorpréndeme» ----

    Journal journal() { return journal; }

    /** Género elegido a mano para partir; vacío: según lo escuchado. */
    String chosenStart() { String g = saved.getString("partida", ""); return Compass.genre(g) == null ? "" : g; }
    void chooseStart(String g) { saved.edit().putString("partida", g).apply(); }

    /** De dónde se parte: lo elegido, o lo escuchado junto con las favoritas. Vacío si aún no se sabe. */
    String start() {
        String chosen = chosenStart();
        if (!chosen.isEmpty()) return chosen;
        List<List<String>> all = new ArrayList<>(); // Una favorita pesa más que una escucha; muchas escuchas pesan más que ella.
        for (Track f : favorites()) if (!f.genres.isEmpty()) all.add(java.util.Arrays.asList(f.genres.split(",")));
        all.addAll(journal.genres());
        return Compass.favorite(all);
    }

    /** Las favoritas de versiones anteriores no guardaban su género: se pregunta una vez al directorio. */
    void learnFavorites(Result<Boolean> r) {
        StringBuilder ids = new StringBuilder();
        for (Track f : favorites()) if (f.country.isEmpty()) ids.append(ids.length() == 0 ? "" : ",").append(f.station);
        if (ids.length() == 0) return;
        ask(() -> {
            java.util.Map<String, Track> fresh = new java.util.HashMap<>();
            for (Track t : tracks(unique(java.util.Collections.singletonList(remembered("/json/stations/byuuid?uuids=" + ids))))) fresh.put(t.station, t);
            synchronized (this) {
                List<Track> all = favorites();
                for (int i = 0; i < all.size(); i++) {
                    Track f = all.get(i), t = fresh.get(f.station);
                    if (t != null) all.set(i, Track.station(f.station, f.title, f.artist, f.album, f.stream, t.genres, t.country));
                }
                keepFavorites(all);
            }
            return true;
        }, r);
    }

    /** Varias emisoras del mismo destino: si una no conecta, el reproductor pasa a la siguiente. */
    void surprise(String from, int way, Result<List<Track>> r) {
        ask(() -> {
            java.util.Random dice = new java.util.Random();
            Set<String> known = journal.known(), countries = journal.countries();
            for (Track f : favorites()) known.add(f.station);
            List<String> avoid = journal.targets();
            List<Track> repeated = new ArrayList<>();
            Set<String> rejected = journal.rejected(), special = new HashSet<>();
            String to = "";
            for (int tries = 0; tries < 3; tries++) {
                to = Compass.choose(from, way, avoid, dice);
                avoid.add(to);
                List<Track> all = to.equals(Compass.ANDEAN) ? andean("") : tracks(musical(to, special)), fresh = new ArrayList<>();
                all.removeIf(t -> rejected.contains(t.station));
                for (Track t : all) if (!known.contains(t.station)) fresh.add(t);
                if (fresh.isEmpty()) { if (repeated.isEmpty()) repeated = because(all, from, to, way, dice, countries, special); continue; }
                if (way != Compass.NEAR) journal.target(to);
                return because(fresh, from, to, way, dice, countries, special);
            }
            return repeated;
        }, r);
    }

    /** Emisoras de música que de verdad dicen ser de ese género; en {@code special} quedan las especializadas. */
    private List<JSONObject> musical(String genre, Set<String> special) throws IOException, JSONException {
        List<String> tags = Compass.genre(genre).tags;
        List<JSONObject> out = new ArrayList<>();
        if (genre.equals(Compass.FOLK)) {
            List<String> filters = new ArrayList<>();
            for (String c : Compass.FOLK_LANDS) filters.add("&tag=folk&countrycode=" + c);
            out.addAll(stations(filters, 60));
        } else out.addAll(byTags(tags, ""));
        out.removeIf(o -> Compass.spoken(o.optString("name", ""), o.optString("tags", ""))
                || approved.wrong(o.optString("stationuuid"), genre) || !Compass.belongs(genre, o.optString("name", ""), o.optString("tags", ""), o.optString("countrycode", "")));
        for (JSONObject o : out) if (Compass.special(genre, o.optString("name", ""), o.optString("tags", ""))) special.add(o.optString("stationuuid"));
        return out;
    }

    /** Al azar, primero entre las especializadas y no solo entre las más populares. Para «lo opuesto» van primero países que no se han oído. */
    private static List<Track> because(List<Track> all, String from, String to, int way, java.util.Random dice, Set<String> countries, Set<String> special) {
        List<Track> mixed = new ArrayList<>(all), out = new ArrayList<>();
        java.util.Collections.shuffle(mixed, dice);
        if (way == Compass.FAR) mixed.sort(java.util.Comparator.comparing(t -> countries.contains(t.country)));
        mixed.sort(java.util.Comparator.comparing(t -> !special.contains(t.station)));
        for (Track t : mixed.subList(0, Math.min(5, mixed.size())))
            out.add(t.because(Compass.why(from, to, way, t.genres.isEmpty() ? new ArrayList<>() : java.util.Arrays.asList(t.genres.split(","))), to));
        return out;
    }
}
