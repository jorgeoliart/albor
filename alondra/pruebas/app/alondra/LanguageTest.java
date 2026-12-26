package app.alondra;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;

public final class LanguageTest {
    private static int good, bad;
    private static void check(String what, boolean ok) { if (ok) good++; else { bad++; System.out.println("FALLA " + what); } }
    private static Set<String> holes(String s) {
        Set<String> out = new TreeSet<>();
        for (Matcher m = Pattern.compile("\\{\\d\\}").matcher(s); m.find(); ) out.add(m.group());
        return out;
    }
    public static void main(String[] a) throws Exception {
        String table = new String(Files.readAllBytes(Paths.get(a[0], "assets/idiomas.txt")), StandardCharsets.UTF_8);
        Set<String> keys = new HashSet<>();
        int columns = L.ALL.length;
        for (String line : table.split("\r?\n")) {
            if (line.startsWith("#") || line.isEmpty()) continue;
            String[] p = line.split("\\|", -1);
            check("columnas: " + line, p.length >= columns);
            check("repetida: " + p[0], keys.add(p[0].replace("\\n", "\n")));
            for (int i = 1; i < Math.min(columns, p.length); i++) {
                check("vacía: " + p[0], !p[i].isEmpty());
                Set<String> want = holes(p[0]), got = holes(p[i]);
                if (p[0].startsWith("Muy lejos {3}")) want = new TreeSet<>(Arrays.asList("{0}", "{1}", "{2}"));
                check("datos distintos: " + p[i], want.equals(got));
                check("saltos distintos: " + p[i], p[0].split("\\\\n", -1).length == p[i].split("\\\\n", -1).length);
            }
        }
        for (String s : Compass.phrases()) check("sin traducir: " + s, keys.contains(s));
        for (String s : Tuning.NAMES) check("ajuste sin traducir: " + s, keys.contains(s) || s.equals("Rock"));
        // Todo L.t("…") del código tiene que estar en la tabla.
        try (Stream<Path> files = Files.walk(Paths.get(a[0], "java"))) {
            for (Path f : (Iterable<Path>) files.filter(x -> x.toString().endsWith(".java"))::iterator)
                for (Matcher m = Pattern.compile("L\\.t\\(\"((?:[^\"\\\\]|\\\\.)*)\"[,)]").matcher(new String(Files.readAllBytes(f), StandardCharsets.UTF_8)); m.find(); )
                    check(f.getFileName() + " sin traducir: " + m.group(1), keys.contains(m.group(1).replace("\\n", "\n")));
        }
        int longest = 0;
        String worst = "";
        for (String[] l : L.ALL) {
            L.load(table, l[0]);
            for (Compass.Genre g : Compass.genres()) for (int way = 0; way < 3; way++) for (String to : Compass.targets(g.name, way)) {
                List<String> says = new ArrayList<>(Arrays.asList(to));
                if (!to.equals("Indie")) says.add("Indie");
                String why = Compass.why(g.name, to, way, says);
                check("hueco sin llenar: " + why, !why.contains("{"));
                if (why.length() > longest) { longest = why.length(); worst = why; }
            }
        }
        check("cabe en pantalla: " + longest + " " + worst, longest <= 215);
        L.load(table, "en");
        check("inglés", Compass.why("Rock", "Fado", Compass.FAR, Arrays.asList("Bossa nova", "Fado"))
                .equals("Far away from rock: fado. Portuguese songs of longing, with Portuguese guitar. This station says it plays fado and bossa nova."));
        check("dato con llaves", L.t("Abrir {0}", "{1} $ x").equals("Open {1} $ x"));
        check("falta: queda en castellano", L.t("no existe").equals("no existe"));
        check("teléfono en quechua", L.fit("qu").equals("es") && L.fit("de").equals("en") && L.fit("pt").equals("pt"));
        System.out.println(good + " bien, " + bad + " fallas (idiomas); el mensaje más largo tiene " + longest + " letras");
        if (bad > 0) System.exit(1);
    }
}
