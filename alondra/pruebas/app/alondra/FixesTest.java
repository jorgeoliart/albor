package app.alondra;

import java.util.Arrays;

public final class FixesTest {
    private static int good, bad;
    private static void check(String what, Object got, Object wanted) {
        if (java.util.Objects.equals(got, wanted)) good++; else { bad++; System.out.println("FALLA " + what + ": " + got + " en vez de " + wanted); }
    }
    public static void main(String[] a) {
        String id = "01234567-89ab-cdef-0123-456789abcdef", other = "11234567-89ab-cdef-0123-456789abcdef";
        Fixes f = new Fixes("# comentario\r\n" + id + "|Fado|Drum and bass\r\n" + other + "|Rock|\nbasura|Fado|\n" + id + "|Inventado|\n");
        check("lee solo lo válido", f.size(), 2);
        check("ya no es fado", f.wrong(id, "Fado"), true);
        check("sigue siendo bossa", f.wrong(id, "Bossa nova"), false);
        check("corrige", f.apply(id, Arrays.asList("Bossa nova", "Fado")), Arrays.asList("Bossa nova", "Drum and bass"));
        check("sin saber qué sonaba", f.apply(other, Arrays.asList("Rock", "Pop")), Arrays.asList("Pop"));
        check("otra emisora no cambia", f.apply("x", Arrays.asList("Rock")), Arrays.asList("Rock"));
        check("vacío", new Fixes("").size(), 0);
        String text = Fixes.share(Arrays.asList(new Fixes.Fix(id, "Flux | Arte", "Alemania", "Fado", "Drum and bass"), new Fixes.Fix(other, "Radio X", "", "Clásica", "")));
        check("se lee", text.contains("• Flux | Arte (Alemania): esperaba fado, sonaba drum and bass") && text.contains("• Radio X: esperaba música clásica y no coincidía"), true);
        check("ida y vuelta", new Fixes(text).size(), 2);
        System.out.println(good + " bien, " + bad + " fallas (correcciones)");
        if (bad > 0) System.exit(1);
    }
}
