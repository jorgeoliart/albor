package app.alondra;

import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.Context;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.ImageDecoder;
import android.graphics.Path;
import android.media.MediaMetadataRetriever;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.util.LruCache;
import android.util.Size;

import java.nio.ByteBuffer;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Carátulas: la del disco si existe; si no, una abstracta que siempre es la misma para ese álbum. */
final class Art {
    interface Ready { void onReady(Bitmap b); }

    private static final ExecutorService POOL = Executors.newFixedThreadPool(2);
    private static final Handler MAIN = new Handler(Looper.getMainLooper());
    private static final LruCache<String, Bitmap> CACHE = new LruCache<String, Bitmap>(24 * 1024 * 1024) {
        @Override protected int sizeOf(String key, Bitmap b) { return b.getByteCount(); }
    };

    private Art() { }

    static void load(Context context, Track t, int size, Ready ready) {
        Context app = context.getApplicationContext();
        String key = t.albumId + "@" + size;
        Bitmap hit = CACHE.get(key);
        if (hit != null) { ready.onReady(hit); return; }
        POOL.execute(() -> {
            Bitmap b = CACHE.get(key);
            if (b == null) {
                if (t.live()) b = generated(t.title.hashCode(), size);
                else {
                    b = real(app, t, size);
                    if (b == null) b = generated(t.album.hashCode(), size);
                }
                CACHE.put(key, b);
            }
            Bitmap done = b;
            MAIN.post(() -> ready.onReady(done));
        });
    }

    private static Bitmap real(Context app, Track t, int size) {
        ContentResolver r = app.getContentResolver();
        Size wanted = new Size(size, size);
        try {
            return r.loadThumbnail(ContentUris.withAppendedId(MediaStore.Audio.Albums.EXTERNAL_CONTENT_URI, t.albumId), wanted, null);
        } catch (Exception | OutOfMemoryError ignored) { }
        MediaMetadataRetriever inside = new MediaMetadataRetriever();
        try {
            inside.setDataSource(app, t.uri());
            byte[] data = inside.getEmbeddedPicture();
            if (data != null) return ImageDecoder.decodeBitmap(ImageDecoder.createSource(ByteBuffer.wrap(data)), (d, info, s) -> {
                d.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
                d.setTargetSampleSize(Math.max(1, Math.min(info.getSize().getWidth(), info.getSize().getHeight()) / size));
            });
        } catch (Exception | OutOfMemoryError ignored) {
        } finally {
            try { inside.release(); } catch (Exception ignored) { }
        }
        try (Cursor c = r.query(MediaStore.Images.Media.EXTERNAL_CONTENT_URI,
                new String[]{MediaStore.Images.Media._ID, MediaStore.Images.Media.DISPLAY_NAME},
                MediaStore.Images.Media.RELATIVE_PATH + " = ?", new String[]{t.folder + "/"}, null)) {
            while (c != null && c.moveToNext())
                if (c.getString(1) != null && c.getString(1).toLowerCase(Locale.ROOT).matches("(cover|folder|front|portada|album|albumart).*"))
                    return r.loadThumbnail(ContentUris.withAppendedId(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, c.getLong(0)), wanted, null);
        } catch (Exception | OutOfMemoryError ignored) { }
        return null;
    }

    static Bitmap generated(int seed, int size) {
        int w = size, h = Math.round(size * 1.2f);
        Bitmap b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(b);
        int kind = Math.floorMod(seed, 4);
        if ((seed >> 4 & 1) == 1) c.scale(-1, 1, w / 2f, 0);
        float s = w / 264f;
        if (kind == 0) {
            c.drawColor(0xFF1D2038);
            c.drawCircle(w * .64f, h * .36f, w * .17f, Curves.fill(Ui.COPPER));
            wave(c, w, h, .56f, .16f, 0, 0xFF4B4379);
            wave(c, w, h, .68f, .13f, .3f, Ui.SHADOW);
            wave(c, w, h, .82f, .12f, .1f, 0xFF141729);
            line(c, w, h, s, 5, 1.4f, Ui.LINE, 0, .56f, .22f, .4f, .4f, .384f, .56f, .584f, .56f, .584f, .7f, .72f, .86f, .7f, 1, .53f);
            line(c, w, h, s, 2.6f, .8f, Ui.INNER, 0, .6f, .22f, .44f, .4f, .42f, .56f, .62f, .56f, .62f, .7f, .76f, .86f, .74f, 1, .57f);
        } else if (kind == 1) {
            c.drawColor(Ui.SHADOW);
            int[] colors = {Ui.ACCENT, Ui.COPPER, Ui.INNER, 0xFF1D2038};
            for (int i = 0; i < 4; i++) {
                float r = w * (.62f - .145f * i);
                c.drawOval(w * .42f - r, h * .82f - r * 1.12f, w * .42f + r, h * .82f + r * 1.12f, Curves.fill(colors[i]));
            }
            c.drawRect(0, h * .82f, w, h, Curves.fill(0xFF1D2038));
            line(c, w, h, s, 4, 1, Ui.LINE, 0, .9f, .3f, .8f, .62f, 1, 1, .84f);
        } else if (kind == 2) {
            c.drawColor(Ui.LINE);
            int[] colors = {0xFF323D70, Ui.SOFT, 0xFFB83F66, Ui.PAPER};
            for (int i = 0; i < 7; i++) {
                float o = i * .1f;
                line(c, w, h, s, 15 - 1.6f * i, 2, colors[i % 4], .02f + o, 1.02f, -.06f + o, .62f, .5f + o * .8f, .66f, .3f + o, .3f,
                        .3f + o, .3f, .2f + o, .1f, .42f + o, .02f, .5f + o, .14f);
            }
        } else {
            c.drawColor(Ui.TRACK);
            int[] colors = {Ui.SOFT, Ui.COPPER, Ui.LINE, Ui.ACCENT};
            for (int i = 0; i < 4; i++) {
                float r = .44f - .11f * i, x = .5f + .03f * i, y = .56f - .03f * i, q = r * w / h;
                line(c, w, h, s, 11 - 1.6f * i, 1.5f, colors[i], x - r, y, x - r, y - q * 1.33f, x + r, y - q * 1.33f, x + r, y,
                        x + r, y, x + r, y + q * 1.2f, x - r * .6f, y + q * 1.25f, x - r * .72f, y + q * .3f);
            }
        }
        return b;
    }

    private static void wave(Canvas c, int w, int h, float y, float amp, float ph, int color) {
        Path p = new Path();
        float x4 = .56f, y4 = y + amp * .15f, x3 = .4f, y3 = y - amp * (1.1f - ph);
        p.moveTo(0, y * h);
        p.cubicTo(w * .22f, (y - amp) * h, w * x3, y3 * h, w * x4, y4 * h);
        p.cubicTo(w * (2 * x4 - x3), (2 * y4 - y3) * h, w * .86f, (y + amp * (.9f - ph)) * h, w, (y - amp * (.2f + ph)) * h);
        p.lineTo(w, h);
        p.lineTo(0, h);
        p.close();
        c.drawPath(p, Curves.fill(color));
    }

    private static void line(Canvas c, int w, int h, float s, float w0, float w1, int color, float... unit) {
        float[] p = new float[unit.length];
        for (int i = 0; i < p.length; i++) p[i] = unit[i] * (i % 2 == 0 ? w : h);
        c.drawPath(Curves.taper(w0 * s + .3f, w1 * s + .2f, 0, p), Curves.fill(color));
    }
}
