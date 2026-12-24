package app.alondra;

import android.app.NotificationManager;
import android.content.ComponentName;
import android.content.Context;
import android.graphics.Bitmap;
import android.media.MediaMetadata;
import android.media.session.MediaController;
import android.media.session.MediaSessionManager;
import android.media.session.PlaybackState;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;

import java.util.ArrayList;
import java.util.List;

/** Lo que suena en Spotify, YouTube Music o Radio Garden, con sus controles, a través de Android. */
final class Remote {
    static final String SPOTIFY = "com.spotify.music", YOUTUBE = "com.google.android.apps.youtube.music", GARDEN = "com.jonathanpuckey.radiogarden";

    private final Context context;
    private final Runnable changed;
    private final ComponentName link;
    private final MediaSessionManager manager;
    private final Handler main = new Handler(Looper.getMainLooper());
    private MediaController controller;
    private List<MediaController> all = new ArrayList<>();
    private String wanted = SPOTIFY;
    private boolean listening;

    private final MediaSessionManager.OnActiveSessionsChangedListener sessions = this::choose;
    private final MediaController.Callback callback = new MediaController.Callback() {
        @Override public void onPlaybackStateChanged(PlaybackState s) { changed.run(); }
        @Override public void onMetadataChanged(MediaMetadata m) { changed.run(); }
        @Override public void onSessionDestroyed() { drop(); changed.run(); }
    };

    Remote(Context c, Runnable changed) {
        context = c;
        this.changed = changed;
        link = new ComponentName(c, LinkService.class);
        manager = c.getSystemService(MediaSessionManager.class);
    }

    /** La edición para compartir no incluye este control: Play Protect bloquea ese permiso fuera de Play Store. */
    boolean supported() {
        try { context.getPackageManager().getServiceInfo(link, 0); return true; }
        catch (android.content.pm.PackageManager.NameNotFoundException e) { return false; }
    }

    boolean allowed() { return context.getSystemService(NotificationManager.class).isNotificationListenerAccessGranted(link); }

    void start() {
        if (listening || !allowed()) return;
        try {
            manager.addOnActiveSessionsChangedListener(sessions, link, main);
            listening = true;
            choose(manager.getActiveSessions(link));
        } catch (SecurityException e) {
            listening = false; // El permiso se retiró justo ahora: Alondra sigue con su propia música.
        }
    }

    void stop() {
        if (listening) manager.removeOnActiveSessionsChangedListener(sessions);
        listening = false;
        all = new ArrayList<>();
        drop();
    }

    private void drop() {
        if (controller != null) controller.unregisterCallback(callback);
        controller = null;
    }

    static String label(String app) { return SPOTIFY.equals(app) ? "Spotify" : YOUTUBE.equals(app) ? "YouTube Music" : "Radio Garden"; }
    private static boolean isPlaying(MediaController c) {
        PlaybackState s = c.getPlaybackState();
        return s != null && (s.getState() == PlaybackState.STATE_PLAYING || s.getState() == PlaybackState.STATE_BUFFERING);
    }

    private void choose(List<MediaController> list) {
        all = list == null ? new ArrayList<>() : list;
        pick();
        changed.run();
    }

    /** Elige la app que se quiere ver y controlar. */
    void look(String app) { wanted = app; pick(); }

    private void pick() {
        MediaController best = null;
        for (MediaController c : all) if (wanted.equals(c.getPackageName())) { best = c; break; }
        drop();
        controller = best;
        if (best != null) best.registerCallback(callback, main);
    }

    boolean playing(String app) {
        for (MediaController c : all) if (app.equals(c.getPackageName()) && isPlaying(c)) return true;
        return false;
    }

    private MediaMetadata data() { return controller == null ? null : controller.getMetadata(); }
    private PlaybackState state() { return controller == null ? null : controller.getPlaybackState(); }
    private String text(String key) { String s = data() == null ? null : data().getString(key); return s == null ? "" : s; }

    boolean available() { return data() != null && !title().isEmpty(); }
    boolean playing() { return controller != null && isPlaying(controller); }
    String title() { return text(MediaMetadata.METADATA_KEY_TITLE); }
    String artist() { return text(MediaMetadata.METADATA_KEY_ARTIST); }
    String album() { return text(MediaMetadata.METADATA_KEY_ALBUM); }
    long duration() { return data() == null ? 0 : Math.max(0, data().getLong(MediaMetadata.METADATA_KEY_DURATION)); }
    boolean can(long action) { return state() != null && (state().getActions() & action) != 0; }

    Bitmap cover() {
        if (data() == null) return null;
        Bitmap b = data().getBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART);
        return b != null ? b : data().getBitmap(MediaMetadata.METADATA_KEY_ART);
    }

    long position() {
        PlaybackState s = state();
        if (s == null) return 0;
        long at = s.getPosition();
        if (s.getState() == PlaybackState.STATE_PLAYING) at += (long) ((SystemClock.elapsedRealtime() - s.getLastPositionUpdateTime()) * s.getPlaybackSpeed());
        return Math.max(0, duration() > 0 ? Math.min(at, duration()) : at);
    }

    void toggle() { if (controller != null) { if (playing()) controller.getTransportControls().pause(); else controller.getTransportControls().play(); } }
    void next() { if (controller != null) controller.getTransportControls().skipToNext(); }
    void previous() { if (controller != null) controller.getTransportControls().skipToPrevious(); }
    void seekTo(long ms) { if (controller != null) controller.getTransportControls().seekTo(ms); }
}
