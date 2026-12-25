package app.alondra;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** Lo escuchado en la radio, para «Sorpréndeme». Se guarda solo en el teléfono y nunca se envía. */
final class Journal {
    private static final int HEARD = 200, OFFERED = 100, TARGETS = 4;
    private final SharedPreferences saved, fixes;

    Journal(Context c) { saved = c.getSharedPreferences("historial", Context.MODE_PRIVATE); fixes = c.getSharedPreferences("correcciones", Context.MODE_PRIVATE); }

    /** Se llama tras unos minutos de escucha, no por abrir una emisora un momento. */
    synchronized void hear(Track t) {
        JSONArray old = read("oidas"), now = new JSONArray();
        try {
            now.put(new JSONObject().put("id", t.station).put("g", t.genres).put("c", t.country));
            for (int i = 0; i < old.length() && now.length() < HEARD; i++) now.put(old.get(i));
            saved.edit().putString("oidas", now.toString()).apply();
        } catch (JSONException ignored) {
            // Sin historial se sigue escuchando igual.
        }
    }

    /** «No coincide»: no vuelve a salir por sorpresa ni cuenta como gusto. Guarda qué se esperaba oír, para poder corregir el mapa. */
    synchronized void reject(Track t) {
        JSONArray old = read("oidas"), now = new JSONArray();
        for (int i = 0; i < old.length(); i++) if (old.optJSONObject(i) != null && !old.optJSONObject(i).optString("id").equals(t.station)) now.put(old.optJSONObject(i));
        saved.edit().putString("oidas", now.toString()).apply();
        try {
            fixes.edit().putString(t.station, new JSONObject().put("nombre", t.title).put("pais", t.country).put("esperado", t.aim).put("dice", t.genres).put("sonaba", "").toString()).apply();
        } catch (JSONException ignored) {
            // No se pudo anotar: la emisora podría volver a salir.
        }
    }

    Set<String> rejected() { return new HashSet<>(fixes.getAll().keySet()); }

    /** Las correcciones de esta persona, por nombre de emisora. */
    List<Fixes.Fix> fixes() {
        List<Fixes.Fix> out = new ArrayList<>();
        for (java.util.Map.Entry<String, ?> e : fixes.getAll().entrySet()) {
            try {
                JSONObject o = new JSONObject(String.valueOf(e.getValue()));
                if (Compass.genre(o.optString("esperado")) != null) out.add(new Fixes.Fix(e.getKey(), o.optString("nombre"), o.optString("pais"), o.optString("esperado"), o.optString("sonaba")));
            } catch (JSONException ignored) {
                // Una nota dañada no impide ver las demás.
            }
        }
        out.sort((a, b) -> a.name.compareToIgnoreCase(b.name));
        return out;
    }

    void heard(String station, String genre) {
        try { fixes.edit().putString(station, new JSONObject(fixes.getString(station, "{}")).put("sonaba", genre).toString()).apply(); }
        catch (JSONException ignored) { /* Queda como estaba. */ }
    }

    void forgive(String station) { fixes.edit().remove(station).apply(); }

    /** Emisoras que ya sonaron por sorpresa: no se repiten pronto. */
    synchronized void offer(String station) { push("dadas", station, OFFERED); }
    synchronized void target(String genre) { push("destinos", genre, TARGETS); }
    List<String> targets() { return strings("destinos"); }

    Set<String> known() {
        Set<String> out = new HashSet<>(strings("dadas"));
        for (JSONObject o : heard()) out.add(o.optString("id"));
        return out;
    }

    Set<String> countries() {
        Set<String> out = new HashSet<>();
        for (JSONObject o : heard()) out.add(o.optString("c"));
        return out;
    }

    List<List<String>> genres() {
        List<List<String>> out = new ArrayList<>();
        for (JSONObject o : heard()) if (!o.optString("g").isEmpty()) out.add(Arrays.asList(o.optString("g").split(",")));
        return out;
    }

    int stations() {
        Set<String> out = new HashSet<>();
        for (JSONObject o : heard()) out.add(o.optString("id"));
        return out.size();
    }

    boolean isEmpty() { return saved.getAll().isEmpty(); }
    synchronized void clear() { saved.edit().clear().apply(); }

    private List<JSONObject> heard() {
        JSONArray a = read("oidas");
        List<JSONObject> out = new ArrayList<>();
        for (int i = 0; i < a.length(); i++) if (a.optJSONObject(i) != null) out.add(a.optJSONObject(i));
        return out;
    }

    private void push(String key, String value, int limit) {
        List<String> all = strings(key);
        all.remove(value);
        all.add(0, value);
        saved.edit().putString(key, new JSONArray(all.subList(0, Math.min(limit, all.size()))).toString()).apply();
    }

    private List<String> strings(String key) {
        JSONArray a = read(key);
        List<String> out = new ArrayList<>();
        for (int i = 0; i < a.length(); i++) out.add(a.optString(i));
        return out;
    }

    private JSONArray read(String key) {
        try { return new JSONArray(saved.getString(key, "[]")); } catch (JSONException e) { return new JSONArray(); }
    }
}
