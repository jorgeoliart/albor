package app.alondra;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Random;

public final class CompassTest {
    private static int good, bad;
    private static void check(String what, Object got, Object wanted) {
        if (java.util.Objects.equals(got, wanted)) good++; else { bad++; System.out.println("FALLA " + what + ": " + got + " en vez de " + wanted); }
    }
    public static void main(String[] a) {
        int size = Compass.genres().size(), longest = 0;
        String worst = "";
        for (Compass.Genre g : Compass.genres()) {
            check(g.name + " llega a todo el mapa", Compass.steps(g.name).size(), size);
            check(g.name + " se reconoce", Compass.of("", g.tags.get(0), g.name.equals(Compass.FOLK) ? "US" : "FR").contains(g.name), true);
            List<String> kin = Compass.kin(g.name), far = Compass.targets(g.name, Compass.FAR);
            check(g.name + " tiene parientes", kin.size() >= 1, true);
            check(g.name + " tiene opuestos", far.size() >= 4, true);
            for (String k : kin) check(g.name + " y " + k + " en los dos sentidos", Compass.kin(k).contains(g.name), true);
            for (String f : far) check(g.name + " lejos de " + f, !kin.contains(f) && !f.equals(g.name), true);
            for (int way = 0; way < 3; way++) for (String to : Compass.targets(g.name, way)) {
                String why = Compass.why(g.name, to, way, new ArrayList<>(new java.util.LinkedHashSet<>(Arrays.asList("Drum and bass", "Clásica", to))));
                check("porqué completo", why.contains("null") || why.contains("  "), false);
                if (why.length() > longest) { longest = why.length(); worst = why; }
            }
        }
        check("porqué cabe en pantalla", longest <= 175, true);
        if (longest > 175) System.out.println(longest + ": " + worst);
        check("palabra completa", Compass.of("", "reggaeton,dubstep", ""), new ArrayList<>());
        check("con tilde", Compass.of("Radio Clásica", "", "ES"), Arrays.asList("Clásica"));
        check("toca de todo", Compass.of("", "rock,pop,jazz,blues,soul,funk,disco", ""), new ArrayList<>());
        check("dub y reggae", Compass.of("Dub Club", "reggae", ""), Arrays.asList("Reggae", "Dub"));
        check("folk griego", Compass.of("Omega Radio Greek Music", "folk,greek pop,mainstream", "GR"), Arrays.asList("Pop", "Tradicional"));
        check("folk de Estados Unidos", Compass.of("Folk Alley", "folk", "US"), Arrays.asList("Folk"));
        check("clásica con ópera", Compass.of("Radio X", "classical,opera", "US"), Arrays.asList("Clásica"));
        check("solo ópera", Compass.of("Classicnl Opera", "opera", "NL"), Arrays.asList("Ópera"));
        check("Queen no es ópera", Compass.belongs(Compass.OPERA, "Exclusively Queen", "opera,rock", "AE"), false);
        check("especializada por nombre", Compass.special("Dub", "King Dub Radio", "a,b,c,d,e"), true);
        check("no especializada", Compass.special("Dub", "Radio X", "a,b,c,d,dub"), false);
        check("dice lo que dice", Compass.why("Rock", "Fado", Compass.FAR, Arrays.asList("Bossa nova", "Fado")),
                "Muy lejos del rock: fado. Canto portugués de nostalgia, con guitarra portuguesa. Esta emisora dice tocar fado y bossa nova.");
        check("toca de todo, avisa", Compass.why("Rock", "Indie", Compass.NEAR, new ArrayList<>()).endsWith("entre muchas otras cosas."), true);
        check("recitación en árabe", Compass.spoken("إذاعة القرآن الكريم", "classical"), true);
        check("recitación", Compass.spoken("Quran Recitation by Sheikh", "arabic"), true);
        check("culto", Compass.spoken("ÚNICA - Gospel Music", "samba"), true);
        check("noticias", Compass.spoken("Radio X", "salsa,noticias"), true);
        check("música árabe", Compass.spoken("OM Kalthom", "arabic,music"), false);
        check("música dub", Compass.spoken("Bristol Sound", "dub,trip-hop"), false);
        check("sin historial", Compass.favorite(new ArrayList<>()), "");
        check("lo más oído", Compass.favorite(Arrays.asList(Arrays.asList("Rock"), Arrays.asList("Dub"), Arrays.asList("Dub"))), "Dub");
        check("manda lo reciente", Compass.favorite(Arrays.asList(Arrays.asList("Rock"), Arrays.asList("Dub"))), "Rock");
        check("género retirado", Compass.favorite(Arrays.asList(Arrays.asList("Inventado"))), "");
        Random dice = new Random(1);
        HashSet<String> seen = new HashSet<>();
        for (int i = 0; i < 200; i++) seen.add(Compass.choose("Dub", Compass.ASIDE, Arrays.asList("Reggae", "Punk"), dice));
        check("evita lo reciente", seen, new HashSet<>(Arrays.asList("Trip hop", "Drum and bass", "Techno")));
        check("nunca se queda sin destino", Compass.choose("Dub", Compass.NEAR, Arrays.asList("Dub"), dice), "Dub");
        check("todo reciente", Compass.choose("Dub", Compass.ASIDE, Compass.kin("Dub"), dice).isEmpty(), false);
        System.out.println(good + " bien, " + bad + " fallas (mapa de géneros); Dub opuesto: " + Compass.targets("Dub", Compass.FAR));
        if (bad > 0) System.exit(1);
    }
}
