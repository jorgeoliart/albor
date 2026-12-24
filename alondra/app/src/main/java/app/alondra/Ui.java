package app.alondra;

import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.RippleDrawable;
import android.graphics.drawable.ShapeDrawable;
import android.graphics.drawable.shapes.RoundRectShape;
import android.text.TextUtils;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.TextView;

import java.util.Arrays;

/** Paleta Medianoche, letras y medidas. El diseño se dibujó sobre un lienzo de 360 × 760. */
final class Ui {
    static final int BG = 0xFF0E101C, PAPER = 0xFF161A2B, LINE = 0xFFA9BDE8, SOFT = 0xFF6A5F9E, COPPER = 0xFFCF9570,
            ACCENT = 0xFFD0607E, SHADOW = 0xFF84344A, TEXT = 0xFFECEAF4, MUTED = 0xFF9C9FB8, TRACK = 0xFF272C44,
            OK = 0xFF6FD0B4, INNER = 0xFFF1C9A8, ON_ACCENT = 0xFF0E101C;
    static final int W = 360, H = 760;

    static float scale = 1;
    private static Typeface regular, medium, semibold, serif;

    static void init(Context c, int width, int height) {
        scale = Math.min(width / (float) W, height / (float) H);
        if (regular != null) return;
        regular = font(c, "PublicSans.ttf", 400);
        medium = font(c, "PublicSans.ttf", 500);
        semibold = font(c, "PublicSans.ttf", 600);
        serif = font(c, "CormorantGaramond-Italic.ttf", 500);
    }

    private static Typeface font(Context c, String file, int weight) {
        Typeface t = new Typeface.Builder(c.getAssets(), "fonts/" + file).setFontVariationSettings("'wght' " + weight).setWeight(weight).build();
        if (t == null) android.util.Log.e("Alondra", "No se pudo cargar la letra " + file);
        return t;
    }

    static int px(float v) { return Math.round(v * scale); }
    static Typeface serif() { return serif; }

    static TextView text(Context c, String s, float size, int weight, int color, int gravity) {
        TextView t = new TextView(c);
        t.setText(s);
        t.setTextSize(TypedValue.COMPLEX_UNIT_PX, size * scale);
        t.setTypeface(weight >= 600 ? semibold : weight >= 500 ? medium : regular);
        t.setTextColor(color);
        t.setGravity(gravity | Gravity.CENTER_VERTICAL);
        t.setIncludeFontPadding(false);
        t.setSingleLine(true);
        t.setEllipsize(TextUtils.TruncateAt.END);
        return t;
    }

    static <V extends View> V put(FrameLayout parent, V v, float x, float y, float w, float h) {
        FrameLayout.LayoutParams p = new FrameLayout.LayoutParams(px(w), px(h));
        p.leftMargin = px(x);
        p.topMargin = px(y);
        parent.addView(v, p);
        return v;
    }

    /** Respuesta al toque; con forma redondeada. */
    static Drawable touch(float radius) {
        float[] r = new float[8];
        Arrays.fill(r, radius * scale);
        return new RippleDrawable(ColorStateList.valueOf(0x33A9BDE8), null, new ShapeDrawable(new RoundRectShape(r, null, null)));
    }
}
