package app.alondra;

import android.content.Context;
import android.database.Cursor;
import android.provider.MediaStore;

import java.text.Collator;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** Música que Android ya tiene catalogada, en la memoria interna y en la microSD. Solo lectura. */
final class Library {
    static final class Group {
        final String title, subtitle;
        final List<Track> tracks;
        Group(String title, String subtitle, List<Track> tracks) {
            this.title = title;
            this.subtitle = subtitle;
            this.tracks = tracks;
        }
    }

    final List<Track> songs;
    final List<Group> albums, artists, folders;

    private Library(List<Track> songs) {
        this.songs = songs;
        albums = group(songs, 0);
        artists = group(songs, 1);
        folders = group(songs, 2);
    }

    static Library empty() { return new Library(new ArrayList<>()); }

    static Library scan(Context context) {
        List<Track> found = new ArrayList<>();
        String[] columns = {
                MediaStore.Audio.Media._ID, MediaStore.Audio.Media.TITLE, MediaStore.Audio.Media.ARTIST,
                MediaStore.Audio.Media.ALBUM, MediaStore.Audio.Media.ALBUM_ID, MediaStore.Audio.Media.DURATION,
                MediaStore.Audio.Media.TRACK, MediaStore.Audio.Media.RELATIVE_PATH,
                MediaStore.Audio.Media.MIME_TYPE, MediaStore.Audio.Media.VOLUME_NAME};
        try (Cursor c = context.getContentResolver().query(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, columns,
                MediaStore.Audio.Media.IS_MUSIC + " != 0", null, null)) {
            while (c != null && c.moveToNext()) {
                String path = text(c.getString(7), "");
                if (path.endsWith("/")) path = path.substring(0, path.length() - 1);
                String volume = text(c.getString(9), "");
                boolean sd = !volume.isEmpty() && !volume.startsWith("external");
                found.add(new Track(c.getLong(0), text(c.getString(1), L.t("Sin título")),
                        text(c.getString(2), L.t("Artista desconocido")), text(c.getString(3), L.t("Sin álbum")),
                        c.getLong(4), c.getLong(5), c.getInt(6),
                        path.isEmpty() ? (sd ? "microSD" : L.t("Memoria interna")) : path, text(c.getString(8), ""), sd));
            }
        }
        Collator order = Collator.getInstance(L.locale());
        found.sort((a, b) -> order.compare(a.title, b.title));
        return new Library(found);
    }

    private static String text(String value, String fallback) {
        return value == null || value.trim().isEmpty() || value.equals("<unknown>") ? fallback : value.trim();
    }

    private static List<Group> group(List<Track> songs, int by) {
        Map<String, List<Track>> map = new LinkedHashMap<>();
        for (Track t : songs) {
            String key = by == 0 ? "" + t.albumId : by == 1 ? t.artist : (t.onSdCard ? "sd:" : "int:") + t.folder;
            map.computeIfAbsent(key, k -> new ArrayList<>()).add(t);
        }
        Collator order = Collator.getInstance(L.locale());
        List<Group> out = new ArrayList<>();
        for (List<Track> l : map.values()) {
            Track f = l.get(0);
            if (by == 0) l.sort((a, b) -> a.number != b.number ? Integer.compare(a.number, b.number) : order.compare(a.title, b.title));
            if (by == 1) l.sort((a, b) -> !a.album.equals(b.album) ? order.compare(a.album, b.album) : Integer.compare(a.number, b.number));
            String count = l.size() == 1 ? L.t("1 canción") : L.t("{0} canciones", l.size());
            if (by == 0) {
                boolean same = true;
                for (Track t : l) same &= t.artist.equals(f.artist);
                out.add(new Group(f.album, same ? f.artist : L.t("Varios artistas"), l));
            } else if (by == 1) {
                out.add(new Group(f.artist, count, l));
            } else {
                out.add(new Group(f.folder.substring(f.folder.lastIndexOf('/') + 1),
                        count + " · " + (f.onSdCard ? "microSD" : L.t("Memoria interna")), l));
            }
        }
        Collections.sort(out, (a, b) -> order.compare(a.title, b.title));
        return out;
    }
}
