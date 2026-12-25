package app.alondra;

import android.content.ContentUris;
import android.net.Uri;
import android.provider.MediaStore;

final class Track {
    final long id, albumId, duration;
    final int number;
    final String title, artist, album, folder, mime;
    final boolean onSdCard;
    /** Solo en emisoras: dirección en vivo e identificador del directorio. */
    final String stream, station;
    /** Solo en emisoras: géneros del mapa separados por comas, código de país y por qué se eligió y a qué género apuntaba (vacíos si no fue sorpresa). */
    final String genres, country, why, aim;

    Track(long id, String title, String artist, String album, long albumId, long duration, int number,
          String folder, String mime, boolean onSdCard) {
        this(id, title, artist, album, albumId, duration, number, folder, mime, onSdCard, null, null, "", "", "", "");
    }

    private Track(long id, String title, String artist, String album, long albumId, long duration, int number,
          String folder, String mime, boolean onSdCard, String stream, String station, String genres, String country, String why, String aim) {
        this.aim = aim;
        this.genres = genres;
        this.country = country;
        this.why = why;
        this.stream = stream;
        this.station = station;
        this.id = id;
        this.title = title;
        this.artist = artist;
        this.album = album;
        this.albumId = albumId;
        this.duration = duration;
        this.number = number;
        this.folder = folder;
        this.mime = mime;
        this.onSdCard = onSdCard;
    }

    static Track station(String uuid, String name, String place, String detail, String url) { return station(uuid, name, place, detail, url, "", ""); }

    static Track station(String uuid, String name, String place, String detail, String url, String genres, String country) {
        long id = -1 - (uuid.hashCode() & 0xFFFFFFFFL);
        return new Track(id, name, place, detail, id, 0, 0, "", "", false, url, uuid, genres, country, "", "");
    }

    Track because(String why, String aim) {
        return new Track(id, title, artist, album, albumId, duration, number, folder, mime, onSdCard, stream, station, genres, country, why, aim);
    }

    boolean live() { return stream != null; }

    Uri uri() { return stream != null ? Uri.parse(stream) : ContentUris.withAppendedId(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, id); }

    static String time(long ms) {
        long s = Math.max(0, ms) / 1000;
        return s >= 3600
                ? String.format(java.util.Locale.ROOT, "%d:%02d:%02d", s / 3600, s / 60 % 60, s % 60)
                : String.format(java.util.Locale.ROOT, "%d:%02d", s / 60, s % 60);
    }
}
