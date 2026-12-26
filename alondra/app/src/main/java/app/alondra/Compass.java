package app.alondra;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.regex.Pattern;

/**
 * El mapa de géneros de «Sorpréndeme», hecho a mano para poder leerlo y corregirlo.
 * No usa nada de Android: se prueba en la PC.
 */
final class Compass {
    /** Frases que se traducen; la prueba revisa que no falte ninguna. */
    static List<String> phrases() {
        List<String> out = new ArrayList<>();
        for (Genre g : ALL.values()) out.add(g.about);
        for (String[] k : KIN) out.add(k[2]);
        return out;
    }

    /** Letras que caben en la pantalla de reproducción. */
    static final int FITS = 175;
    static final int NEAR = 0, ASIDE = 1, FAR = 2;
    static final String ANDEAN = "Andina", FOLK = "Folk", ROOTS = "Tradicional", OPERA = "Ópera";
    /** Donde «folk» suele querer decir canción de autor acústica. En el resto del mundo es la música tradicional del lugar. */
    static final List<String> FOLK_LANDS = Arrays.asList("US", "GB", "IE", "CA", "AU", "NZ");

    static final class Genre {
        final String name, about;
        /** Etiquetas del directorio de emisoras. */
        final List<String> tags;
        private final Pattern words;
        Genre(String name, String tags, String about) {
            this.name = name;
            this.about = about;
            this.tags = Arrays.asList(tags.split(","));
            StringBuilder any = new StringBuilder();
            for (String t : this.tags) any.append(any.length() == 0 ? "" : "|").append(Pattern.quote(Andes.plain(t)));
            words = Pattern.compile("(?<![\\p{L}\\p{N}])(" + any + ")(?![\\p{L}\\p{N}])");
        }
    }

    /** Nombre, etiquetas y una frase para conocerlo. */
    private static final String[][] GENRES = {
            {"Reggae", "reggae", "Nació en Jamaica a fines de los 60, con el acento en el contratiempo."},
            {"Dub", "dub", "Versiones de estudio con mucho bajo, eco y silencios."},
            {"Ska", "ska", "Música jamaicana bailable, con vientos y guitarra a contratiempo."},
            {"Dancehall", "dancehall,ragga", "La música jamaicana de las fiestas con grandes parlantes."},
            {"Trip hop", "trip-hop,trip hop,triphop", "Ritmos lentos y ambiente de película, con raíz en Bristol."},
            {"Drum and bass", "drum and bass,jungle,dnb", "Baterías rapidísimas sobre bajos lentos, del Londres de los 90."},
            {"Hip hop", "hip hop,hiphop,rap", "Rimas sobre ritmos, nacido en las fiestas del Bronx."},
            {"Funk", "funk", "El ritmo manda: bajo, batería y guitarra en un solo engranaje."},
            {"Soul", "soul", "Voces intensas, con la emoción de la iglesia llevada a la canción."},
            {"Disco", "disco", "Música de pista de los 70, con pulso constante y cuerdas."},
            {"House", "house,deep house", "Baile electrónico nacido en los clubes de Chicago."},
            {"Techno", "techno", "Música de máquinas nacida en Detroit, repetitiva y profunda."},
            {"Ambient", "ambient", "Sonido para habitar más que para bailar."},
            {"Rock", "rock,classic rock", "Guitarras eléctricas, bajo y batería."},
            {"Indie", "indie,alternative,indie rock", "Rock hecho al margen de lo más comercial."},
            {"Punk", "punk", "Canciones cortas, rápidas y directas."},
            {"New wave", "new wave,synthpop", "Sintetizadores y melodías del cambio a los 80."},
            {"Metal", "metal,heavy metal", "Guitarras densas y mucha potencia."},
            {"Psicodelia", "psychedelic,psychedelic rock", "Rock que experimenta con ecos, capas y viajes largos."},
            {"Pop", "pop", "Canciones pensadas para quedarse en la memoria."},
            {"Blues", "blues", "Del sur de Estados Unidos: raíz de buena parte del rock."},
            {"Jazz", "jazz", "Improvisación y conversación entre músicos."},
            {"Country", "country", "Canciones que cuentan historias, del sur rural de Estados Unidos."},
            {FOLK, "folk", "Canción acústica en inglés, de raíz popular."},
            {ROOTS, "folk,traditional,folklore", "La música de raíz de cada país, con sus danzas e instrumentos."},
            {"Céltica", "celtic,irish", "Violines, flautas y gaitas de Irlanda, Escocia y sus vecinos."},
            {"Clásica", "classical,clasica,choral", "Orquestas, piano y coros, en la tradición escrita de Europa."},
            {OPERA, "opera", "Teatro cantado, con orquesta y grandes voces."},
            {"Bossa nova", "bossa nova", "Samba en voz baja, con guitarra y acordes de jazz."},
            {"Samba", "samba", "Percusión y canto del Brasil afrodescendiente."},
            {"Salsa", "salsa", "Raíz cubana y puertorriqueña que creció en Nueva York."},
            {"Cumbia", "cumbia", "Nació en Colombia y cada país la hizo suya."},
            {ANDEAN, "andina,huayno", "Huaynos y otras músicas de los Andes, distintas en cada zona."},
            {"Tango", "tango", "Música del Río de la Plata, con el bandoneón al centro."},
            {"Flamenco", "flamenco", "Cante, guitarra y palmas de Andalucía."},
            {"Fado", "fado", "Canto portugués de nostalgia, con guitarra portuguesa."},
            {"Africana", "african music,afrobeat", "Ritmos de un continente entero, muy distintos entre sí."},
            {"Árabe", "arabic,arabic music", "Melodías con notas que el piano no tiene."}};

    /** Parentescos: cada frase vale en los dos sentidos. */
    private static final String[][] KIN = {
            {"Reggae", "Dub", "El dub nació del reggae: en el estudio dejaban casi solo bajo, batería y eco."},
            {"Reggae", "Ska", "El reggae salió del ska jamaicano de los 60, con el pulso más lento."},
            {"Reggae", "Dancehall", "El dancehall creció en Jamaica a partir del reggae."},
            {"Dub", "Trip hop", "El trip hop heredó los bajos y los ecos del dub."},
            {"Dub", "Drum and bass", "El drum and bass tomó del dub sus bajos profundos."},
            {"Dub", "Techno", "El dub techno une el pulso de uno con los ecos del otro."},
            {"Dub", "Punk", "En el Londres de fines de los 70, punk y dub compartieron público y escenarios."},
            {"Ska", "Punk", "Muchas bandas mezclaron el ska con la velocidad del punk."},
            {"Dancehall", "Hip hop", "DJ Kool Herc, nacido en Jamaica, llevó al Bronx la costumbre de los grandes parlantes."},
            {"Trip hop", "Hip hop", "El trip hop tomó los ritmos del hip hop y los volvió lentos."},
            {"Trip hop", "Ambient", "Comparten la calma y el gusto por crear atmósferas."},
            {"Drum and bass", "Techno", "Los dos crecieron en las fiestas rave."},
            {"Hip hop", "Funk", "Muchísimas bases del hip hop salen de discos de funk."},
            {"Hip hop", "Jazz", "Grupos como A Tribe Called Quest rimaron sobre fragmentos de jazz."},
            {"Funk", "Soul", "James Brown llevó el soul hacia el funk al poner el ritmo por delante."},
            {"Funk", "Disco", "La música disco tomó los bajos del funk y los llevó a la pista."},
            {"Funk", "Africana", "Fela Kuti unió el funk con ritmos de África occidental y nació el afrobeat."},
            {"Soul", "Blues", "El soul lleva dentro el blues y el canto de iglesia."},
            {"Disco", "House", "El house nació cuando los DJ de Chicago rehicieron la música disco."},
            {"Disco", "Pop", "El pop de baile aprendió mucho de la música disco."},
            {"House", "Techno", "El house de Chicago y el techno de Detroit crecieron casi a la vez en los 80."},
            {"Techno", "Ambient", "En las fiestas de techno había salas tranquilas donde sonaba ambient."},
            {"Techno", "New wave", "Los pioneros de Detroit escuchaban a Kraftwerk y el pop de sintetizadores."},
            {"Ambient", "Clásica", "Erik Satie ya imaginaba una música de fondo décadas antes del ambient."},
            {"Rock", "Blues", "El rock nació, en buena parte, de electrificar y acelerar el blues."},
            {"Rock", "Punk", "El punk devolvió el rock a lo básico: pocos acordes y mucha energía."},
            {"Rock", "Metal", "El metal llevó el rock pesado de fines de los 60 hacia algo más denso."},
            {"Rock", "Indie", "El indie es rock que tomó un camino propio."},
            {"Rock", "Psicodelia", "La psicodelia abrió el rock de los 60 a los ecos y los viajes largos."},
            {"Rock", "Folk", "En los 60, Bob Dylan pasó del folk a la guitarra eléctrica."},
            {"Rock", "Pop", "Se han mezclado desde el principio: piensa en los Beatles."},
            {"Punk", "Indie", "El indie heredó del punk la idea de hacerlo uno mismo."},
            {"Punk", "New wave", "La new wave salió del punk, con más melodía y sintetizadores."},
            {"New wave", "Pop", "La new wave llenó de sintetizadores el pop de los 80."},
            {"Indie", "Psicodelia", "Muchas bandas indie volvieron a los ecos de la psicodelia."},
            {"Psicodelia", "Cumbia", "En el Perú, grupos como Los Destellos tocaron cumbia con guitarras psicodélicas."},
            {"Blues", "Jazz", "El jazz creció usando la forma y las notas del blues."},
            {"Blues", "Country", "Compartieron canciones y músicos en el sur de Estados Unidos."},
            {"Country", "Folk", "Los dos vienen de la canción popular contada con guitarra."},
            {"Folk", "Céltica", "Muchas canciones folk cruzaron el Atlántico desde Irlanda y Escocia."},
            {FOLK, ROOTS, "El folk en inglés también empezó como música de pueblo."},
            {ROOTS, ANDEAN, "Las dos se aprenden en fiestas y pueblos, de una generación a otra."},
            {ROOTS, "Céltica", "La música céltica es la tradición de Irlanda, Escocia y sus vecinos."},
            {"Jazz", "Bossa nova", "Stan Getz y João Gilberto unieron el jazz con la bossa nova."},
            {"Jazz", "Salsa", "Comparten músicos, vientos e improvisación en Nueva York."},
            {"Jazz", "Flamenco", "Paco de Lucía improvisó junto a músicos de jazz."},
            {"Bossa nova", "Samba", "La bossa nova es hija del samba, tocada en voz baja."},
            {"Salsa", "Cumbia", "Las dos mezclan herencias africanas y americanas en el Caribe."},
            {"Salsa", "Africana", "En el corazón de la salsa hay ritmos llevados de África a Cuba."},
            {"Samba", "Africana", "El samba guarda la percusión que llegó a Brasil desde África."},
            {"Cumbia", ANDEAN, "La chicha peruana mezcló la cumbia con melodías del huayno."},
            {"Tango", "Clásica", "Astor Piazzolla llevó el tango a la sala de conciertos."},
            {"Tango", "Fado", "Dos cantos de puerto y nostalgia, uno en Buenos Aires y otro en Lisboa."},
            {"Flamenco", "Árabe", "Andalucía vivió siglos de cultura árabe, y muchos oyen esa huella en el flamenco."},
            {"Clásica", OPERA, "La ópera une la orquesta clásica con el teatro."}};

    private static final Map<String, Genre> ALL = new LinkedHashMap<>();
    private static final Map<String, Map<String, String>> NEXT = new HashMap<>();
    static {
        for (String[] g : GENRES) { ALL.put(g[0], new Genre(g[0], g[1], g[2])); NEXT.put(g[0], new LinkedHashMap<>()); }
        for (String[] k : KIN) { NEXT.get(k[0]).put(k[1], k[2]); NEXT.get(k[1]).put(k[0], k[2]); }
    }

    private Compass() { }

    static Collection<Genre> genres() { return ALL.values(); }
    static Genre genre(String name) { return ALL.get(name); }
    static List<String> kin(String name) { return new ArrayList<>(NEXT.get(name).keySet()); }

    private static final Pattern SPOKEN = Pattern.compile("\\b(news|noticias|informacion|talk|hablada|sports?|deportes|quran|koran|coran|islam\\w*|christian\\w*|cristian\\w*|catholic|catolic\\w*|evangel\\w*|gospel|religio\\w*|bibl\\w*)\\b|القران|قران");

    /** Noticias, deportes o culto: no sirven como sorpresa musical. Siguen en Explorar y en la búsqueda. */
    static boolean spoken(String name, String tags) { return SPOKEN.matcher(Andes.plain(name + " , " + tags)).find(); }

    /** Géneros que reconoce en una emisora. Si dice tocar de todo, no enseña nada y queda vacío. */
    static List<String> of(String name, String tags, String country) {
        List<String> out = new ArrayList<>();
        for (Genre g : ALL.values()) if (belongs(g.name, name, tags, country)) out.add(g.name);
        return out.size() > 5 ? new ArrayList<>() : out;
    }

    /** Si la emisora dice ser de ese género. Tres casos necesitan más que la etiqueta. */
    static boolean belongs(String genre, String name, String tags, String country) {
        String title = Andes.plain(name), labels = Andes.plain(tags);
        if (!ALL.get(genre).words.matcher(title + " , " + labels).find()) return false;
        if (genre.equals(FOLK)) return FOLK_LANDS.contains(country);
        if (genre.equals(ROOTS)) return !country.isEmpty() && !FOLK_LANDS.contains(country) && !country.equals("PE");
        // Muchas de clásica llevan también «ópera», y alguna de rock por un disco de Queen.
        if (genre.equals(OPERA)) return title.contains("oper") || title.contains("опер") || !labels.contains("classic") && !labels.contains("rock") && !labels.contains("pop");
        return true;
    }

    /** Especializada: lleva el género en el nombre o tiene pocas etiquetas. */
    static boolean special(String genre, String name, String tags) {
        return ALL.get(genre).words.matcher(Andes.plain(name)).find() || tags.split(",").length <= 3;
    }

    /** El nombre del género dentro de una frase. */
    static String said(String genre) {
        if (Arrays.asList(ANDEAN, ROOTS, "Clásica", "Céltica", "Africana", "Árabe").contains(genre)) return L.t("música " + genre.toLowerCase(java.util.Locale.ROOT));
        return L.t(genre).toLowerCase(java.util.Locale.ROOT);
    }

    /** Solo el castellano necesita «del rock» o «de la salsa»; los otros idiomas usan frases que lo evitan. */
    private static String away(String genre) {
        String g = said(genre);
        return (g.startsWith("música") || Arrays.asList("Cumbia", "Salsa", "Psicodelia", OPERA, "Bossa nova", "New wave").contains(genre) ? "de la " : "del ") + g;
    }

    private static String list(List<String> genres) {
        StringBuilder out = new StringBuilder();
        for (int i = 0; i < genres.size(); i++)
            out.append(i == 0 ? "" : i < genres.size() - 1 ? ", " : L.code().equals("es") && genres.get(i).startsWith("I") ? " e " : L.t(" y ")).append(said(genres.get(i)));
        return out.toString();
    }

    /** Pasos desde un género a todos los demás. */
    static Map<String, Integer> steps(String from) {
        Map<String, Integer> out = new LinkedHashMap<>();
        ArrayDeque<String> line = new ArrayDeque<>();
        out.put(from, 0);
        line.add(from);
        while (!line.isEmpty()) {
            String at = line.poll();
            for (String n : NEXT.get(at).keySet()) if (!out.containsKey(n)) { out.put(n, out.get(at) + 1); line.add(n); }
        }
        return out;
    }

    /** Destinos posibles. Lo opuesto son los más lejanos: al menos cuatro, para que varíe. */
    static List<String> targets(String from, int way) {
        if (way == NEAR) return new ArrayList<>(java.util.Collections.singletonList(from));
        if (way == ASIDE) return kin(from);
        Map<String, Integer> steps = steps(from);
        List<String> out = new ArrayList<>();
        for (int far = java.util.Collections.max(steps.values()); far > 2 && out.size() < 4; far--)
            for (Map.Entry<String, Integer> e : steps.entrySet()) if (e.getValue() == far) out.add(e.getKey());
        return out;
    }

    /** Elige un destino evitando los más recientes, mientras quede otro. */
    static String choose(String from, int way, List<String> recent, Random dice) {
        List<String> all = targets(from, way);
        for (String r : recent) if (all.size() > 1) all.remove(r);
        return all.get(dice.nextInt(all.size()));
    }

    /** El porqué: primero el camino entre géneros; después, lo que la emisora dice de sí misma, sin darlo por seguro. */
    static String why(String from, String to, int way, List<String> says) {
        String road = way == NEAR ? L.t("Sigues en {0}, con una emisora nueva para ti.", said(from))
                : way == ASIDE ? L.t("De {0} a {1}. {2}", said(from), said(to), L.t(NEXT.get(from).get(to)))
                : L.t("Muy lejos {3}: {1}. {2}", said(from), said(to), L.t(genre(to).about), away(from));
        road = road.substring(0, 1).toUpperCase(java.util.Locale.ROOT) + road.substring(1);
        if (says.isEmpty()) return road + " " + L.t("Esta emisora dice tocar {0}, entre muchas otras cosas.", said(to));
        List<String> all = new ArrayList<>(says);
        all.remove(to);
        all.add(0, to);
        String out = "";
        for (int n = Math.min(3, all.size()); n > 0; n--) {
            out = road + " " + L.t("Esta emisora dice tocar {0}.", list(all.subList(0, n)));
            if (out.length() <= FITS) break;
        }
        return out;
    }

    /** Lo más escuchado, dando más peso a lo reciente. La lista va de lo más nuevo a lo más viejo. */
    static String favorite(List<List<String>> heard) {
        Map<String, Double> sum = new LinkedHashMap<>();
        double weight = 1;
        for (List<String> genres : heard) {
            for (String g : genres) if (ALL.containsKey(g)) sum.merge(g, weight / genres.size(), Double::sum);
            weight *= .95;
        }
        String best = "";
        double top = 0;
        for (Map.Entry<String, Double> e : sum.entrySet()) if (e.getValue() > top + 1e-9) { top = e.getValue(); best = e.getKey(); }
        return best;
    }
}
