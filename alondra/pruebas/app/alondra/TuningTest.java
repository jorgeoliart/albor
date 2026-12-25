package app.alondra;

import java.util.Arrays;

public final class TuningTest {
    private static int good, bad;
    private static void check(String what, Object got, Object wanted) {
        if (java.util.Objects.equals(got, wanted)) good++; else { bad++; System.out.println("FALLA " + what + ": " + got + " en vez de " + wanted); }
    }
    public static void main(String[] a) {
        float[] usual = {60, 230, 910, 3600, 14000};
        check("graves", Arrays.toString(Tuning.preset("Graves", usual)), "[6, 4, 0, 0, 1]");
        check("plano", Arrays.toString(Tuning.preset("Plano", usual)), "[0, 0, 0, 0, 0]");
        check("desconocido", Arrays.toString(Tuning.preset("X", usual)), "[0, 0, 0, 0, 0]");
        check("otras bandas", Arrays.toString(Tuning.preset("Graves", new float[]{31, 125, 500, 2000, 8000, 16000})), "[6, 5, 2, 0, 1, 1]");
        check("sin realce", Tuning.word(new int[]{0, -3}, 0), "Sin realce");
        check("suave", Tuning.word(new int[]{3, 0}, 0), "Realce suave");
        check("graves suman", Tuning.word(new int[]{5, 0}, 100), "Realce alto · puede distorsionar");
        check("riesgo", Tuning.risky(new int[]{7}, 0), true);
        for (String n : Tuning.NAMES) check("ajuste sin riesgo " + n, Tuning.risky(Tuning.preset(n, usual), 0), false);
        check("Hz", Tuning.hz(230), "230 Hz");
        check("kHz", Tuning.hz(3600), "3.6 kHz");
        check("kHz entero", Tuning.hz(14000), "14 kHz");
        check("guardar y leer", Arrays.toString(Tuning.load(Tuning.save(new int[]{1, -2, 3}), 3)), "[1, -2, 3]");
        check("otro teléfono", Arrays.toString(Tuning.load("1,2", 3)), "[0, 0, 0]");
        check("dañado", Arrays.toString(Tuning.load("1,x,3", 3)), "[0, 0, 0]");
        check("límite", Arrays.toString(Tuning.load("99,-99", 2)), "[12, -12]");
        System.out.println(good + " bien, " + bad + " fallas (ecualizador)");
        if (bad > 0) System.exit(1);
    }
}
