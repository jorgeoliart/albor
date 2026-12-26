package app.alondra;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Shader;
import android.view.View;
import android.widget.Button;
import android.widget.ImageButton;
import android.widget.SeekBar;

/** Controles propios. Heredan de los de Android para conservar foco, tacto y lector de pantalla. */
final class Widgets {
    static final String HOME = "M4 11 L12 4 L20 11 M6.5 9.5 V20 H17.5 V9.5", LIBRARY = "M5 4 V20 M10 4 V20 M14.5 4.6 L19.5 19.4",
            SOUND = "M6 4 V20 M12 4 V20 M18 4 V20 M3.5 14 H8.5 M9.5 8 H14.5 M15.5 16 H20.5", BACK = "M14.5 5 L7.5 12 L14.5 19",
            SHUFFLE = "M3 7 H7 C12 7 12 17 17 17 H21 M18 14 L21 17 L18 20 M3 17 H7 C9 17 10 15.6 11 14 M14 9.6 C15 8 15.8 7 17 7 H21 M18 4 L21 7 L18 10",
            REPEAT = "M4 11 V9 C4 7 5 6 7 6 H20 M17 3 L20 6 L17 9 M20 13 V15 C20 17 19 18 17 18 H4 M7 15 L4 18 L7 21",
            REPEAT_ONE = REPEAT + " M11 10.2 L12.6 9.4 V14.6", LIST = "M4 7 H20 M4 12 H20 M4 17 H13",
            FIND = "M17 10.5 C17 14.1 14.1 17 10.5 17 C6.9 17 4 14.1 4 10.5 C4 6.9 6.9 4 10.5 4 C14.1 4 17 6.9 17 10.5 M15.4 15.4 L20.5 20.5",
            HEART = "M12 20 C5 15 3 12 3 8.6 C3 5.8 5 4 7.4 4 C9.4 4 11 5 12 6.8 C13 5 14.6 4 16.6 4 C19 4 21 5.8 21 8.6 C21 12 19 15 12 20 Z",
            CLOSE = "M6 6 L18 18 M18 6 L6 18",
            PLAY = "M7 4.5 L19.5 12 L7 19.5 Z", PAUSE = "M6.5 5 H10 V19 H6.5 Z M14 5 H17.5 V19 H14 Z",
            NEXT = "M5 5.5 L15 12 L5 18.5 Z M16.5 5.5 H19 V18.5 H16.5 Z", PREVIOUS = "M19 5.5 L9 12 L19 18.5 Z M5 5.5 H7.5 V18.5 H5 Z";

    private Widgets() { }

    static final class Icon extends ImageButton {
        private Path path;
        private Paint paint;
        private final float size;
        boolean solid;

        Icon(Context c, String shape, String label, int color, float size, boolean solid) {
            super(c);
            this.size = size;
            this.solid = solid;
            setBackground(Ui.touch(24));
            set(shape, label, color);
        }

        void set(String shape, String label, int color) {
            path = Curves.parse(shape);
            paint = solid ? Curves.fill(color) : Curves.stroke(color, 1.7f);
            setContentDescription(label);
            invalidate();
        }

        @Override protected void onDraw(Canvas c) {
            float s = size * Ui.scale / 24;
            c.translate(getWidth() / 2f - 12 * s, getHeight() / 2f - 12 * s);
            c.scale(s, s);
            c.drawPath(path, paint);
        }
    }

    /** Píldora con sombra sólida; al pulsar baja y la pierde. */
    static final class Pill extends ImageButton {
        private final float w, h, icon;
        private Path path;
        private final Paint body = Curves.fill(Ui.ACCENT), shadow = Curves.fill(Ui.SHADOW),
                inner = Curves.stroke(Ui.INNER, 1), ink = Curves.fill(Ui.ON_ACCENT);

        Pill(Context c, float w, float h, float icon) {
            super(c);
            this.w = w;
            this.h = h;
            this.icon = icon;
            setBackground(null);
            set(false);
        }

        void set(boolean playing) {
            path = Curves.parse(playing ? PAUSE : PLAY);
            setContentDescription(playing ? L.t("Pausar") : L.t("Reproducir"));
            invalidate();
        }

        @Override protected void drawableStateChanged() { super.drawableStateChanged(); invalidate(); }

        @Override protected void onDraw(Canvas c) {
            c.scale(Ui.scale, Ui.scale);
            float r = h / 2;
            if (isPressed()) c.translate(0, 3); else c.drawRoundRect(0, 4, w, h + 4, r, r, shadow);
            c.drawRoundRect(0, 0, w, h, r, r, body);
            inner.setStrokeWidth(isFocused() ? 2.4f : 1);
            c.drawRoundRect(5.5f, 5.5f, w - 5.5f, h - 5.5f, r - 5, r - 5, inner);
            float s = icon / 24;
            c.translate(w / 2 - 12 * s, h / 2 - 12 * s);
            c.scale(s, s);
            c.drawPath(path, ink);
        }
    }

    /** Botón de contorno con texto. */
    static Button outline(Context c, String label, boolean active) {
        Button b = new Button(c) {
            final Paint edge = Curves.stroke(Ui.SOFT, 1.4f);
            @Override protected void onDraw(Canvas canvas) {
                edge.setColor(isSelected() || isPressed() ? Ui.ACCENT : Ui.SOFT);
                edge.setStrokeWidth(1.4f * Ui.scale);
                float i = Ui.scale, r = getHeight() / 2f;
                canvas.drawRoundRect(i, i, getWidth() - i, getHeight() - i, r, r, edge);
                super.onDraw(canvas);
            }
        };
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(android.util.TypedValue.COMPLEX_UNIT_PX, 14 * Ui.scale);
        b.setTypeface(Ui.text(c, "", 14, 600, 0, 0).getTypeface());
        b.setTextColor(active ? Ui.ACCENT : Ui.TEXT);
        b.setSelected(active);
        b.setBackground(Ui.touch(22));
        b.setStateListAnimator(null);
        b.setPadding(Ui.px(8), 0, Ui.px(8), 0);
        b.setMaxLines(1);
        b.setAutoSizeTextTypeUniformWithConfiguration(Math.round(10 * Ui.scale), Math.round(14 * Ui.scale), 1, android.util.TypedValue.COMPLEX_UNIT_PX); // Cada idioma mide distinto.
        return b;
    }

    /** Avance dibujado como curva de latigazo. */
    static final class Whip extends SeekBar {
        private static final float[] X = {6, 60, 104, 150, 150, 196, 240, 290}, Y = {30, 2, 4, 24, 24, 44, 42, 14};
        private final Path track = new Path(), done = new Path();
        private final Paint rail = Curves.stroke(Ui.TRACK, 5), progress = Curves.stroke(Ui.ACCENT, 5),
                knob = Curves.fill(Ui.ACCENT), ring = Curves.stroke(Ui.INNER, 1.4f);

        Whip(Context c) {
            super(c);
            setBackground(null);
            setPadding(Ui.px(6), 0, Ui.px(6), 0);
            setMax(1000);
        }

        private static float bez(float[] v, float t) {
            int o = t < 1 ? 0 : 4;
            float a = t < 1 ? t : t - 1, u = 1 - a;
            return u * u * u * v[o] + 3 * u * u * a * v[o + 1] + 3 * u * a * a * v[o + 2] + a * a * a * v[o + 3];
        }

        @Override protected void onDraw(Canvas c) {
            c.scale(Ui.scale, Ui.scale);
            float goal = X[0] + (X[7] - X[0]) * getProgress() / Math.max(1f, getMax()), kx = X[0], ky = Y[0];
            track.rewind();
            done.rewind();
            track.moveTo(X[0], Y[0]);
            done.moveTo(X[0], Y[0]);
            for (int i = 1; i <= 80; i++) {
                float t = i / 40f, x = bez(X, t), y = bez(Y, t);
                track.lineTo(x, y);
                if (x <= goal + .01f) { done.lineTo(x, y); kx = x; ky = y; }
            }
            c.drawPath(track, rail);
            c.drawPath(done, progress);
            c.drawCircle(kx, ky, isPressed() || isFocused() ? 11 : 9, knob);
            c.drawCircle(kx, ky, isPressed() || isFocused() ? 11 : 9, ring);
        }
    }

    /** Medidor delgado; el estado siempre va además en palabras, al lado. */
    static final class Bar extends View {
        private float fraction;
        private final Paint rail = Curves.fill(Ui.TRACK), edge = Curves.stroke(0x66CF9570, 1), body = Curves.fill(Ui.LINE);

        Bar(Context c) { super(c); }

        void set(float f, int color) { fraction = Math.max(0, Math.min(1, f)); body.setColor(color); invalidate(); }

        @Override protected void onDraw(Canvas c) {
            c.scale(Ui.scale, Ui.scale);
            float w = getWidth() / Ui.scale, y = getHeight() / Ui.scale / 2 - 4;
            c.drawRoundRect(1, y, w - 1, y + 8, 4, 4, rail);
            if (fraction > 0) c.drawRoundRect(1, y, 1 + Math.max(8, (w - 2) * fraction), y + 8, 4, 4, body);
            c.drawRoundRect(.5f, y - .5f, w - .5f, y + 8.5f, 4.5f, 4.5f, edge);
        }
    }

    /** Volumen: el mismo medidor, pero se puede arrastrar. */
    static final class Volume extends SeekBar {
        private final Paint rail = Curves.fill(Ui.TRACK), body = Curves.fill(Ui.LINE), knob = Curves.fill(Ui.ACCENT), ring = Curves.stroke(Ui.INNER, 1.4f);

        Volume(Context c) { super(c); setBackground(null); setPadding(Ui.px(10), 0, Ui.px(10), 0); }

        @Override protected void onDraw(Canvas c) {
            c.scale(Ui.scale, Ui.scale);
            float w = getWidth() / Ui.scale, y = getHeight() / Ui.scale / 2, x = 10 + (w - 20) * getProgress() / Math.max(1f, getMax());
            c.drawRoundRect(6, y - 4, w - 6, y + 4, 4, 4, rail);
            c.drawRoundRect(6, y - 4, x, y + 4, 4, 4, body);
            c.drawCircle(x, y, 9, knob);
            c.drawCircle(x, y, 9, ring);
        }
    }

    /** Control vertical de una banda del ecualizador. */
    static final class Fader extends SeekBar {
        private final Paint rail = Curves.stroke(Ui.TRACK, 5), knob = Curves.fill(Ui.ACCENT), quiet = Curves.fill(Ui.SOFT), ring = Curves.stroke(Ui.INNER, 1.4f);
        boolean active = true;

        Fader(Context c) { super(c); setBackground(null); setPadding(0, 0, 0, 0); }

        static float place(float fraction, float height) { return height - 14 - (height - 28) * fraction; }

        @Override public boolean onTouchEvent(android.view.MotionEvent e) {
            if (!isEnabled()) return false;
            int a = e.getActionMasked();
            if (a == android.view.MotionEvent.ACTION_DOWN) { setPressed(true); getParent().requestDisallowInterceptTouchEvent(true); }
            if (a != android.view.MotionEvent.ACTION_CANCEL) {
                float h = getHeight() / Ui.scale, f = (h - 14 - e.getY() / Ui.scale) / (h - 28);
                setProgress(Math.round(Math.max(0, Math.min(1, f)) * getMax()));
            }
            if (a == android.view.MotionEvent.ACTION_UP || a == android.view.MotionEvent.ACTION_CANCEL) setPressed(false);
            return true;
        }

        @Override protected void onDraw(Canvas c) {
            c.scale(Ui.scale, Ui.scale);
            float x = getWidth() / Ui.scale / 2, h = getHeight() / Ui.scale, y = place(getProgress() / Math.max(1f, getMax()), h);
            c.drawLine(x, 14, x, h - 14, rail);
            c.drawCircle(x, y, isPressed() || isFocused() ? 12 : 10, active ? knob : quiet);
            c.drawCircle(x, y, isPressed() || isFocused() ? 12 : 10, ring);
        }
    }

    /** Une las bandas con una sola curva, detrás de los controles. */
    static final class Curve extends View {
        private float[] at = {};
        private final Paint middle = Curves.stroke(Ui.TRACK, 1.2f), line = Curves.stroke(Ui.LINE, 2.4f), quiet = Curves.stroke(Ui.SOFT, 1.6f);
        private boolean active;

        Curve(Context c) { super(c); }

        void show(float[] fractions, boolean active) { at = fractions; this.active = active; invalidate(); }

        @Override protected void onDraw(Canvas c) {
            c.scale(Ui.scale, Ui.scale);
            float w = getWidth() / Ui.scale, h = getHeight() / Ui.scale, step = at.length == 0 ? w : w / at.length;
            c.drawLine(0, h / 2, w, h / 2, middle);
            if (at.length == 0) return;
            Path p = new Path();
            float x = step / 2, y = Fader.place(at[0], h);
            p.moveTo(0, y);
            p.lineTo(x, y);
            for (int i = 1; i < at.length; i++) {
                float nx = x + step, ny = Fader.place(at[i], h);
                p.cubicTo(x + step * .5f, y, nx - step * .5f, ny, nx, ny);
                x = nx;
                y = ny;
            }
            p.lineTo(w, y);
            c.drawPath(p, active ? line : quiet);
        }
    }

    /** Fondo y marcos de cada pantalla. */
    static final class Backdrop extends View {
        static final int ARCH = 0, OCTAGON = 1, VITRAL = 2;
        private final int kind;
        private Bitmap cover;
        private final Paint picture = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        private final Path window = Curves.vitral(30, 26, 300, 378), frame = Curves.vitral(20, 16, 320, 398), fillet = Curves.vitral(25.5f, 21.5f, 309, 387);
        private final Path[] whips;
        private final Path outer, inside;
        private final Paint paper = Curves.fill(Ui.PAPER), empty = Curves.fill(Ui.TRACK), line = Curves.stroke(Ui.LINE, 1.8f),
                copper = Curves.stroke(Ui.COPPER, .8f), first = Curves.fill(Ui.LINE), others = Curves.fill(Ui.COPPER);

        Backdrop(Context c, int kind) {
            super(c);
            this.kind = kind;
            float w = Ui.W, h = Ui.H;
            if (kind == VITRAL) whips = new Path[]{
                    Curves.taper(1.8f, .5f, 2.6f, 20, 404, 8, 490, 24, 560, 14, 640, 14, 640, 8, 716, 70, 746, 168, 744),
                    Curves.taper(.5f, .5f, 1.3f, 24, 600, 20, 690, 66, 736, 134, 737),
                    Curves.taper(1.8f, .6f, 0, 340, 378, 352, 470, 334, 560, 344, 640, 344, 640, 350, 706, 306, 740, 236, 742)};
            else if (kind == ARCH) whips = new Path[]{
                    Curves.taper(.8f, 3.4f, 0, 20, h - 330, 38, h - 250, 6, h - 170, 22, h - 92, 22, h - 92, 29, h - 42, 62, h - 19, 146, h - 17),
                    Curves.taper(.6f, 1.6f, 0, 26, h - 150, 26, h - 72, 48, h - 26, 118, h - 22),
                    Curves.taper(.6f, 1.8f, 0, w - 20, h - 96, w - 25, h - 46, w - 50, h - 22, w - 112, h - 19)};
            else whips = new Path[0];
            outer = kind == ARCH ? Curves.arch(6, 6, 348, 748, .6f, 18) : Curves.octagon(6, 6, 348, 748, 18);
            inside = kind == ARCH ? Curves.arch(12, 12, 336, 736, .6f, 16) : Curves.octagon(12, 12, 336, 736, 16);
        }

        /** Mientras se ve, el fondo queda como una sola imagen: no se vuelve a dibujar en cada cuadro. */
        @Override public void onVisibilityAggregated(boolean visible) {
            super.onVisibilityAggregated(visible);
            setLayerType(visible ? LAYER_TYPE_HARDWARE : LAYER_TYPE_NONE, null);
        }

        void setCover(Bitmap b) {
            cover = b;
            if (b != null) picture.setShader(shader(b, 30, 26, 300, 378));
            invalidate();
        }

        @Override protected void onDraw(Canvas c) {
            c.scale(Ui.scale, Ui.scale);
            if (kind == VITRAL) {
                c.drawColor(Ui.PAPER);
                c.drawPath(window, cover == null ? empty : picture);
                c.drawPath(frame, line);
                c.drawPath(fillet, copper);
            } else {
                c.drawPath(outer, paper);
                c.drawPath(outer, line);
                c.drawPath(inside, copper);
            }
            for (int i = 0; i < whips.length; i++) c.drawPath(whips[i], i == 0 ? first : others);
        }
    }

    static final class Emblem extends View {
        Emblem(Context c) { super(c); }
        @Override protected void onDraw(Canvas c) { c.scale(Ui.scale, Ui.scale); Curves.emblem(c); }
    }

    /** Carátula pequeña en arco con doble filete. */
    static final class Cover extends View {
        private final float w, h, gap;
        private final Path window, outer, fillet;
        private final Paint picture = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        private Bitmap cover;
        private long wanted;

        Cover(Context c, float w, float h, float gap) {
            super(c);
            this.w = w;
            this.h = h;
            this.gap = gap;
            float W = w + 2 * gap, H = h + 2 * gap;
            window = Curves.arch(gap, gap, w, h, .86f, 0);
            outer = Curves.arch(1, 1, W - 2, H - 2, .86f, 0);
            fillet = Curves.arch(gap - 2.5f, gap - 2.5f, w + 5, h + 5, .86f, 0);
        }

        /** Imagen que ya viene de otra app. */
        void show(Bitmap b) {
            wanted = Long.MIN_VALUE;
            cover = b;
            if (b != null) picture.setShader(shader(b, gap, gap, w, h));
            invalidate();
        }

        void show(Track t) {
            if (t == null) { cover = null; wanted = -1; invalidate(); return; }
            if (wanted == t.albumId && cover != null) return;
            wanted = t.albumId;
            cover = null;
            invalidate();
            Art.load(getContext(), t, 256, b -> {
                if (wanted != t.albumId) return;
                cover = b;
                picture.setShader(shader(b, gap, gap, w, h));
                invalidate();
            });
        }

        @Override protected void onMeasure(int a, int b) { setMeasuredDimension(Ui.px(w + 2 * gap), Ui.px(h + 2 * gap)); }

        @Override protected void onDraw(Canvas c) {
            c.scale(Ui.scale, Ui.scale);
            c.drawPath(window, cover == null ? Curves.fill(Ui.TRACK) : picture);
            c.drawPath(outer, Curves.stroke(Ui.LINE, 1.2f));
            c.drawPath(fillet, Curves.stroke(Ui.COPPER, .9f));
        }
    }

    /** Llena el recuadro sin deformar la imagen. */
    static Shader shader(Bitmap b, float x, float y, float w, float h) {
        BitmapShader s = new BitmapShader(b, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP);
        float k = Math.max(w / b.getWidth(), h / b.getHeight());
        Matrix m = new Matrix();
        m.setScale(k, k);
        m.postTranslate(x + (w - b.getWidth() * k) / 2, y + (h - b.getHeight() * k) / 2);
        s.setLocalMatrix(m);
        return s;
    }
}
