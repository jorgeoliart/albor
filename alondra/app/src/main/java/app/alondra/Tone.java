package app.alondra;

import android.content.Context;
import android.content.SharedPreferences;
import android.media.audiofx.BassBoost;
import android.media.audiofx.Equalizer;

/** Ecualizador del teléfono aplicado solo a lo que suena en Alondra. Apagado, no toca el sonido. */
final class Tone {
    private final SharedPreferences saved;
    private final int session;
    private Equalizer equalizer;
    private BassBoost booster;
    private float[] hz = {};
    private int[] levels = {};
    private int bass, low = -Tuning.LIMIT, high = Tuning.LIMIT;
    private boolean on, tried;
    private String name;

    Tone(Context c, int session) {
        this.session = session;
        saved = c.getSharedPreferences("sonido", Context.MODE_PRIVATE);
        on = saved.getBoolean("encendido", false);
        name = saved.getString("ajuste", Tuning.NAMES[0]);
        bass = Math.max(0, Math.min(100, saved.getInt("graves", 0)));
        if (on) open();
    }

    /** Devuelve falso si este teléfono no ofrece ecualizador. */
    boolean open() {
        if (tried) return equalizer != null;
        tried = true;
        try {
            Equalizer e = new Equalizer(0, session);
            equalizer = e;
            hz = new float[e.getNumberOfBands()];
            for (short i = 0; i < hz.length; i++) hz[i] = e.getCenterFreq(i) / 1000f;
            low = Math.max(-Tuning.LIMIT, e.getBandLevelRange()[0] / 100);
            high = Math.min(Tuning.LIMIT, e.getBandLevelRange()[1] / 100);
            levels = Tuning.load(saved.getString("niveles", ""), hz.length);
        } catch (RuntimeException e) {
            android.util.Log.w("Alondra", "Sin ecualizador", e);
            if (equalizer != null) equalizer.release();
            equalizer = null;
            on = false;
            return false;
        }
        try {
            booster = new BassBoost(0, session);
            if (!booster.getStrengthSupported()) { booster.release(); booster = null; }
        } catch (RuntimeException e) {
            booster = null; // Hay teléfonos con ecualizador y sin refuerzo de graves.
        }
        apply();
        return true;
    }

    void release() {
        if (equalizer != null) equalizer.release();
        if (booster != null) booster.release();
        equalizer = null;
        booster = null;
    }

    boolean on() { return on; }
    boolean hasBass() { return booster != null; }
    String name() { return name; }
    float[] hz() { return hz; }
    int[] levels() { return levels; }
    int bass() { return booster == null ? 0 : bass; }
    int low() { return low; }
    int high() { return high; }

    void turn(boolean on) { this.on = on && open(); apply(); }

    void choose(String preset) {
        if (!open()) return;
        name = preset;
        levels = Tuning.preset(preset, hz);
        on = true;
        apply();
    }

    void level(int band, int db) {
        levels[band] = Math.max(low, Math.min(high, db));
        name = Tuning.CUSTOM;
        on = true;
        apply();
    }

    void bass(int percent) { bass = percent; on = true; apply(); }

    private void apply() {
        if (equalizer == null) return;
        try {
            for (short i = 0; i < levels.length; i++) equalizer.setBandLevel(i, (short) (levels[i] * 100));
            equalizer.setEnabled(on);
            if (booster != null) {
                booster.setStrength((short) (bass * 10));
                booster.setEnabled(on && bass > 0);
            }
        } catch (RuntimeException e) {
            android.util.Log.w("Alondra", "El teléfono rechazó el ajuste", e);
        }
        saved.edit().putBoolean("encendido", on).putString("ajuste", name).putString("niveles", Tuning.save(levels)).putInt("graves", bass).apply();
    }
}
