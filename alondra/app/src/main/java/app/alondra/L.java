package app.alondra;

import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Textos en el idioma elegido. La clave es la frase en castellano; si falta una traducción, queda igual.
 * Sin nada de Android, para probarlo en la PC. Lo guardado (géneros, ajustes) sigue en castellano: solo cambia lo que se ve.
 */
final class L {
    /** Cada idioma con su propio nombre y sus letras: los países no son dueños de los idiomas. */
    static final String[][] ALL = {{"es", "Castellano"}, {"en", "English"}, {"fr", "Français"}, {"pt", "Português"}, {"it", "Italiano"}};
    private static volatile Map<String, String> words = new HashMap<>();
    private static volatile String code = "es";

    private L() { }

    static String code() { return code; }
    static Locale locale() { return new Locale(code); }

    static String name(String wanted) {
        for (String[] l : ALL) if (l[0].equals(wanted)) return l[1];
        return "";
    }

    /** El del teléfono si lo tenemos. Desde quechua y aimara, castellano; desde cualquier otro, inglés. */
    static String fit(String phone) {
        if (!name(phone).isEmpty()) return phone;
        return phone.equals("qu") || phone.equals("ay") ? "es" : "en";
    }

    static void load(String table, String wanted) {
        Map<String, String> found = new HashMap<>();
        int column = 0;
        String[] head = table.split("\r?\n", 2)[0].split("\\|");
        for (int i = 0; i < head.length; i++) if (head[i].equals(wanted)) column = i;
        if (column > 0) for (String line : table.split("\r?\n")) {
            if (line.startsWith("#")) continue;
            String[] p = line.split("\\|", -1);
            if (p.length > column && !p[column].isEmpty()) found.put(p[0].replace("\\n", "\n"), p[column].replace("\\n", "\n"));
        }
        words = found;
        code = wanted;
    }

    static String t(String es) { return words.getOrDefault(es, es); }

    static String t(String es, Object... data) {
        String s = t(es);
        StringBuilder out = new StringBuilder();
        for (int i = 0; i < s.length(); i++) {
            if (s.charAt(i) == '{' && i + 2 < s.length() && s.charAt(i + 2) == '}') {
                int n = s.charAt(i + 1) - '0';
                if (n >= 0 && n < data.length) { out.append(data[n]); i += 2; continue; }
            }
            out.append(s.charAt(i));
        }
        return out.toString();
    }
}
