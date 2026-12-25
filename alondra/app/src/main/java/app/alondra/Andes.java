package app.alondra;

import java.text.Normalizer;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Reconoce emisoras andinas del Perú. Cada radio llena sus datos a su manera: aquí se juntan
 * las variantes (con o sin tildes, en quechua, por ciudad) y, si no hay región, la ubicación.
 */
final class Andes {
    static final class Zone {
        final String name;
        private final Pattern words;
        private final double[] places;
        Zone(String name, String words, double... places) {
            this.name = name;
            this.words = Pattern.compile("\\b(" + words + ")\\b");
            this.places = places;
        }
    }

    static final Zone[] ZONES = {
            new Zone("Áncash", "ancash|ankash|huaraz|caraz|yungay|carhuaz", -9.53, -77.53),
            new Zone("Apurímac", "apurima[ckq]|abancay|andahuaylas|chalhuanca|chincheros", -13.63, -72.88, -13.66, -73.38),
            new Zone("Arequipa", "arequipa|ariqipa|chivay|colca", -16.40, -71.54),
            new Zone("Ayacucho", "ayacucho|ayakuchu|huamanga|huanta|puquio", -13.16, -74.22),
            new Zone("Cajamarca", "cajamarca|kashamarka|chota|cutervo|bambamarca|celendin", -7.16, -78.51, -6.56, -78.65),
            new Zone("Cusco", "cu[sz]co|qosqo|qusqu|sicuani|quillabamba|urubamba|espinar", -13.53, -71.97, -14.27, -71.23),
            new Zone("Huancavelica", "huancavelica|wankawillka|lircay", -12.79, -74.97),
            new Zone("Huánuco", "huanuco|wanuku", -9.93, -76.24),
            new Zone("Junín", "junin|hunin|huancayo|jauja|tarma|la oroya|chupaca|concepcion", -12.07, -75.21, -11.42, -75.69),
            new Zone("Pasco", "pasco|pasqu", -10.68, -76.26),
            new Zone("Puno", "puno|punu|juliaca|ayaviri|azangaro|ilave|huancane", -15.84, -70.02, -15.50, -70.13)};

    private static final Pattern OTHER_REGION = Pattern.compile("\\b(lima|callao|ica|piura|tumbes|lambayeque|la libertad|loreto|ucayali|san martin|amazonas|madre de dios|amarumayu|tacna|moquegua)\\b");
    private static final Pattern SURE = Pattern.compile("\\bandin[oa]s?\\b|huayn|wayn[uo]|quechua|qhichwa|runasimi|a[iy]mara|vernacul|huaylas|huaylars|sicuri|incaic");
    private static final Pattern LIKELY = Pattern.compile("folk|folcl|folkl|folck");
    private static final Pattern RELIGIOUS = Pattern.compile("cristian|christian|bibl|gospel|religi|catolic|evangel");

    private Andes() { }

    static String plain(String s) {
        return Normalizer.normalize(s, Normalizer.Form.NFD).replaceAll("\\p{M}+", "").toLowerCase(Locale.ROOT);
    }

    static boolean music(String name, String tags, String language) {
        String all = plain(name + " , " + tags + " , " + language);
        return SURE.matcher(all).find() || LIKELY.matcher(all).find() && !RELIGIOUS.matcher(all).find();
    }

    /** Zona andina o null. Manda la región declarada; luego nombre y etiquetas; al final, la ubicación. */
    static Zone zone(String name, String state, String tags, double lat, double lon) {
        String declared = plain(state);
        Zone z = named(declared);
        if (z != null || OTHER_REGION.matcher(declared).find()) return z;
        z = named(plain(name));
        if (z != null) return z;
        z = named(plain(tags));
        if (z != null || Double.isNaN(lat) || Double.isNaN(lon)) return z;
        for (Zone x : ZONES)
            for (int i = 0; i < x.places.length; i += 2)
                if (km(lat, lon, x.places[i], x.places[i + 1]) < 40) return x;
        return null;
    }

    static Zone named(String plain) {
        for (Zone z : ZONES) if (z.words.matcher(plain).find()) return z;
        return null;
    }

    /** Solo lo que tiene el género como palabra completa; primero lo que lo lleva en el nombre o tiene pocas etiquetas. */
    static <T> java.util.List<T> special(java.util.List<T> all, java.util.List<String> genre,
            java.util.function.Function<T, String> name, java.util.function.Function<T, String> tags) {
        StringBuilder any = new StringBuilder();
        for (String g : genre) any.append(any.length() == 0 ? "" : "|").append(Pattern.quote(plain(g)));
        Pattern word = Pattern.compile("(?<![\\p{L}\\p{N}])(" + any + ")(?![\\p{L}\\p{N}])");
        java.util.List<T> first = new java.util.ArrayList<>(), others = new java.util.ArrayList<>();
        for (T t : all) {
            String labels = tags.apply(t);
            boolean named = word.matcher(plain(name.apply(t))).find();
            if (!named && !word.matcher(plain(labels)).find()) continue;
            (named || labels.split(",").length <= 6 ? first : others).add(t);
        }
        first.addAll(others);
        return first;
    }

    private static double km(double a, double b, double c, double d) {
        double y = (a - c) * 111, x = (b - d) * 111 * Math.cos(Math.toRadians(a));
        return Math.sqrt(x * x + y * y);
    }
}
