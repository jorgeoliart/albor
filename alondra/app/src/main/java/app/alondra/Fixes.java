package app.alondra;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Correcciones del mapa de emisoras. Sin nada de Android, para probarlas en la PC.
 * Cada línea: código de la emisora | género que no era | género que sonaba (vacío si no se sabe).
 */
final class Fixes {
    static final class Fix {
        final String station, name, country, expected, heard;
        Fix(String station, String name, String country, String expected, String heard) {
            this.station = station; this.name = name; this.country = country; this.expected = expected; this.heard = heard;
        }
        String line() { return station + "|" + expected + "|" + heard; }
    }

    private static final Pattern ID = Pattern.compile("[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}");
    private final Map<String, List<Fix>> all = new HashMap<>();

    /** Lee las correcciones aprobadas que vienen con la app. Lo que no se entiende se ignora. */
    Fixes(String text) {
        for (String raw : text.split("\n")) {
            Fix f = read(raw.trim());
            if (f != null) all.computeIfAbsent(f.station, k -> new ArrayList<>()).add(f);
        }
    }

    static Fix read(String line) {
        String[] p = line.split("\\|", -1);
        if (p.length != 3 || !ID.matcher(p[0]).matches() || Compass.genre(p[1]) == null || !p[2].isEmpty() && Compass.genre(p[2]) == null) return null;
        return new Fix(p[0], "", "", p[1], p[2]);
    }

    boolean wrong(String station, String genre) {
        for (Fix f : all.getOrDefault(station, new ArrayList<>())) if (f.expected.equals(genre)) return true;
        return false;
    }

    /** Géneros de la emisora, ya corregidos. */
    List<String> apply(String station, List<String> genres) {
        List<String> out = new ArrayList<>(genres);
        for (Fix f : all.getOrDefault(station, new ArrayList<>())) {
            out.remove(f.expected);
            if (!f.heard.isEmpty() && !out.contains(f.heard)) out.add(f.heard);
        }
        return out;
    }

    int size() { return all.size(); }

    /** Lo que se comparte: arriba para leer, abajo para la herramienta. Solo emisoras y géneros. */
    static String share(List<Fix> fixes) {
        StringBuilder people = new StringBuilder(L.t("Correcciones para la radio de Alondra") + "\n"), machine = new StringBuilder();
        for (Fix f : fixes) {
            people.append("\n• ").append(f.name).append(f.country.isEmpty() ? "" : " (" + f.country + ")").append(": ")
                    .append(f.heard.isEmpty() ? L.t("esperaba {0} y no coincidía", Compass.said(f.expected)) : L.t("esperaba {0}, sonaba {1}", Compass.said(f.expected), Compass.said(f.heard)));
            machine.append("\n").append(f.line());
        }
        return people + "\n\n" + L.t("Datos para Alondra:") + machine + "\n";
    }
}
