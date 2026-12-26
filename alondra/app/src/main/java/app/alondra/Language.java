package app.alondra;

import android.content.Context;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

/** Elige y carga el idioma de la app. Vacío significa «como el teléfono». */
final class Language {
    private static String loaded = "";

    private Language() { }

    static String chosen(Context c) { return c.getSharedPreferences("idioma", Context.MODE_PRIVATE).getString("codigo", ""); }

    static void choose(Context c, String code) {
        c.getSharedPreferences("idioma", Context.MODE_PRIVATE).edit().putString("codigo", code).apply();
        init(c);
    }

    static synchronized void init(Context c) {
        String saved = chosen(c), wanted = L.name(saved).isEmpty() ? L.fit(Locale.getDefault().getLanguage()) : saved;
        if (wanted.equals(loaded)) return;
        try (InputStream in = c.getAssets().open("idiomas.txt")) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] b = new byte[16384];
            for (int n; (n = in.read(b)) > 0; ) out.write(b, 0, n);
            L.load(new String(out.toByteArray(), StandardCharsets.UTF_8), wanted);
            loaded = wanted;
        } catch (IOException e) {
            android.util.Log.w("Alondra", "No se pudieron leer los idiomas", e);
        }
    }
}
