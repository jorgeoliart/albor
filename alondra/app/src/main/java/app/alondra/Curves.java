package app.alondra;

import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;

/** Curvas en latigazo: trazos que se afinan, arcos y el marco Vitral. Unidades del lienzo 360 × 760. */
final class Curves {
    private Curves() { }

    /** {@code p}: segmentos cúbicos seguidos, 8 números cada uno. {@code peak}: grosor extra en el centro. */
    static Path taper(float w0, float w1, float peak, float... p) {
        int steps = 26, segments = p.length / 8, n = segments * (steps + 1);
        float[] x = new float[n], y = new float[n];
        for (int s = 0, k = 0; s < segments; s++) {
            int o = s * 8;
            for (int i = 0; i <= steps; i++, k++) {
                float t = i / (float) steps, u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
                x[k] = a * p[o] + b * p[o + 2] + c * p[o + 4] + d * p[o + 6];
                y[k] = a * p[o + 1] + b * p[o + 3] + c * p[o + 5] + d * p[o + 7];
            }
        }
        float[] nx = new float[n], ny = new float[n];
        for (int i = 0; i < n; i++) {
            int a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
            float dx = x[b] - x[a], dy = y[b] - y[a], m = (float) Math.hypot(dx, dy);
            if (m == 0) m = 1;
            float f = i / (float) (n - 1), w = (w0 + (w1 - w0) * f + peak * (float) Math.sin(Math.PI * f)) / 2;
            nx[i] = -dy / m * w;
            ny[i] = dx / m * w;
        }
        Path out = new Path();
        out.moveTo(x[0] + nx[0], y[0] + ny[0]);
        for (int i = 1; i < n; i++) out.lineTo(x[i] + nx[i], y[i] + ny[i]);
        for (int i = n - 1; i >= 0; i--) out.lineTo(x[i] - nx[i], y[i] - ny[i]);
        out.close();
        return out;
    }

    private static void top(Path p, float x, float y, float w, float ratio) {
        float a = w / 2, k = .5523f, h = a * ratio;
        p.moveTo(x, y + h);
        p.cubicTo(x, y + h * (1 - k), x + a * (1 - k), y, x + a, y);
        p.cubicTo(x + a * (1 + k), y, x + w, y + h * (1 - k), x + w, y + h);
    }

    static Path arch(float x, float y, float w, float h, float ratio, float cut) {
        Path p = new Path();
        top(p, x, y, w, ratio);
        p.lineTo(x + w, y + h - cut);
        p.lineTo(x + w - cut, y + h);
        p.lineTo(x + cut, y + h);
        p.lineTo(x, y + h - cut);
        p.close();
        return p;
    }

    /** Arco con base ondulada: la carátula de «Reproduciendo». */
    static Path vitral(float x, float y, float w, float h) {
        Path p = new Path();
        top(p, x, y, w, .86f);
        p.lineTo(x + w, y + h - 34);
        p.cubicTo(x + w * .72f, y + h + 18, x + w * .36f, y + h - 62, x, y + h - 8);
        p.close();
        return p;
    }

    static Path octagon(float x, float y, float w, float h, float c) {
        Path p = new Path();
        p.moveTo(x + c, y);
        p.lineTo(x + w - c, y);
        p.lineTo(x + w, y + c);
        p.lineTo(x + w, y + h - c);
        p.lineTo(x + w - c, y + h);
        p.lineTo(x + c, y + h);
        p.lineTo(x, y + h - c);
        p.lineTo(x, y + c);
        p.close();
        return p;
    }

    static Paint fill(int color) {
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(color);
        return p;
    }

    static Paint stroke(int color, float width) {
        Paint p = fill(color);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(width);
        p.setStrokeCap(Paint.Cap.ROUND);
        p.setStrokeJoin(Paint.Join.ROUND);
        return p;
    }

    /** Emblema del amanecer, en una caja de 132 × 66. */
    static void emblem(Canvas c) {
        float[][] arcs = {{50, 4.2f, 1.4f}, {37, 2.6f, 1}, {24, 2, .8f}};
        int[] colors = {Ui.LINE, Ui.COPPER, Ui.SOFT};
        for (int i = 0; i < 3; i++) {
            float r = arcs[i][0], v = r * .92f;
            c.drawPath(taper(arcs[i][1], arcs[i][2], 0,
                    66 - r, 54, 66 - r, 54 - v * .55f, 66 - r * .55f, 54 - v, 66, 54 - v,
                    66, 54 - v, 66 + r * .55f, 54 - v, 66 + r, 54 - v * .55f, 66 + r * .94f, 54 - v * .12f), fill(colors[i]));
        }
        c.drawPath(taper(3.4f, .9f, 0, 0, 58, 36, 46, 80, 70, 118, 56, 118, 56, 132, 50, 130, 38, 121, 41), fill(Ui.LINE));
    }

    /** Lee los trazos de los iconos: M L H V C Z en coordenadas absolutas. */
    static Path parse(String data) {
        Path p = new Path();
        java.util.Scanner s = new java.util.Scanner(data.replaceAll("([MLHVCZ])", " $1 ")).useLocale(java.util.Locale.ROOT);
        char op = 'M';
        float x = 0, y = 0;
        while (s.hasNext()) {
            if (s.hasNext("[MLHVCZ]")) {
                op = s.next().charAt(0);
                if (op == 'Z') p.close();
                continue;
            }
            float a = s.nextFloat();
            switch (op) {
                case 'M': x = a; y = s.nextFloat(); p.moveTo(x, y); op = 'L'; break;
                case 'L': x = a; y = s.nextFloat(); p.lineTo(x, y); break;
                case 'H': x = a; p.lineTo(x, y); break;
                case 'V': y = a; p.lineTo(x, y); break;
                default:
                    float b = s.nextFloat(), c = s.nextFloat(), d = s.nextFloat();
                    x = s.nextFloat();
                    y = s.nextFloat();
                    p.cubicTo(a, b, c, d, x, y);
            }
        }
        return p;
    }
}
