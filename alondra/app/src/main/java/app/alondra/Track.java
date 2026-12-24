package app.alondra;

import android.content.ContentUris;
import android.net.Uri;
import android.provider.MediaStore;

final class Track {
    final long id, albumId, duration;
    final int number;
    final String title, artist, album, folder, mime;
    final boolean onSdCard;

    Track(long id, String title, String artist, String album, long albumId, long duration, int number,
          String folder, String mime, boolean onSdCard) {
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

    Uri uri() { return ContentUris.withAppendedId(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, id); }

    static String time(long ms) {
        long s = Math.max(0, ms) / 1000;
        return s >= 3600
                ? String.format(java.util.Locale.ROOT, "%d:%02d:%02d", s / 3600, s / 60 % 60, s % 60)
                : String.format(java.util.Locale.ROOT, "%d:%02d", s / 60, s % 60);
    }
}
