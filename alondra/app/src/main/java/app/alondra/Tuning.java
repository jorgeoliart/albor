package app.alondra;

/** Cálculos del ecualizador, sin nada de Android para poder probarlos en la PC. Niveles en decibelios. */
final class Tuning {
    static final int LIMIT = 12;
    static final String CUSTOM = "A mi gusto";
    static final String[] NAMES = {"Plano", "Graves", "Voz", "Rock", "Acústica", "Andina"};
    private static final float[] AT = {60, 230, 910, 3600, 14000};
    private static final float[][] CURVES = {{0, 0, 0, 0, 0}, {6, 4, 0, 0, 1}, {-3, 0, 3, 3, 0}, {4, 2, -1, 2, 4}, {2, 1, 0, 2, 3}, {-1, 1, 2, 4, 3}};

    private Tuning() { }

    /** Lleva un ajuste a las bandas que tenga cada teléfono. */
    static int[] preset(String name, float[] hz) {
        int[] out = new int[hz.length];
        for (int p = 0; p < NAMES.length; p++) if (NAMES[p].equals(name)) for (int i = 0; i < hz.length; i++) out[i] = Math.round(at(CURVES[p], hz[i]));
        return out;
    }

    private static float at(float[] curve, float hz) {
        if (hz <= AT[0]) return curve[0];
        for (int i = 1; i < AT.length; i++) if (hz <= AT[i]) {
            double t = Math.log(hz / AT[i - 1]) / Math.log(AT[i] / AT[i - 1]);
            return (float) (curve[i - 1] + (curve[i] - curve[i - 1]) * t);
        }
        return curve[AT.length - 1];
    }

    /** Graves de 0 a 100. El aviso va en palabras, no solo en color. */
    static String word(int[] levels, int bass) {
        int top = top(levels, bass);
        return top == 0 ? "Sin realce" : top <= 3 ? "Realce suave" : top <= 6 ? "Realce moderado" : "Realce alto · puede distorsionar";
    }

    static boolean risky(int[] levels, int bass) { return top(levels, bass) > 6; }

    private static int top(int[] levels, int bass) {
        int top = 0;
        for (int l : levels) top = Math.max(top, l);
        return top + Math.round(bass * 6 / 100f);
    }

    static String bassWord(int bass) { return bass == 0 ? "Sin refuerzo" : bass < 35 ? "Suave" : bass <= 70 ? "Medio" : "Fuerte"; }

    static String hz(float hz) {
        if (hz < 1000) return Math.round(hz) + " Hz";
        float k = Math.round(hz / 100) / 10f;
        return (k == Math.rint(k) ? "" + (int) k : "" + k) + " kHz";
    }

    static String save(int[] levels) {
        StringBuilder s = new StringBuilder();
        for (int l : levels) s.append(s.length() == 0 ? "" : ",").append(l);
        return s.toString();
    }

    /** Si lo guardado no sirve para este teléfono, queda plano. */
    static int[] load(String saved, int bands) {
        int[] out = new int[bands];
        String[] parts = saved.split(",");
        if (parts.length != bands) return out;
        try {
            for (int i = 0; i < bands; i++) out[i] = Math.max(-LIMIT, Math.min(LIMIT, Integer.parseInt(parts[i].trim())));
        } catch (NumberFormatException e) {
            return new int[bands];
        }
        return out;
    }
}
