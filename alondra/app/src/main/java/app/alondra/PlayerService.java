package app.alondra;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.drawable.Icon;
import android.media.AudioAttributes;
import android.media.AudioDeviceInfo;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.MediaPlayer;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.net.wifi.WifiManager;
import android.os.Binder;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;

/** Reproduce la cola aunque la pantalla esté apagada. Todo ocurre en el hilo principal. */
public final class PlayerService extends Service {
    interface Listener { void onPlayerChanged(); }

    final class LocalBinder extends Binder { PlayerService service() { return PlayerService.this; } }

    private static final String CHANNEL = "musica";
    private static final int NOTE = 1;
    private static final String TOGGLE = "app.alondra.TOGGLE", NEXT = "app.alondra.NEXT", PREV = "app.alondra.PREV";

    private final LocalBinder binder = new LocalBinder();
    private final PlayQueue<Track> queue = new PlayQueue<>(new Random());
    private final AudioAttributes attributes = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build();

    private AudioManager audio;
    private AudioFocusRequest focus;
    private MediaSession session;
    private Listener listener;
    private MediaPlayer player, following;
    private int followingIndex = -1, audioSession, failures;
    private boolean ready, followingReady, wantsToPlay, resumeAfterFocus, noisyRegistered, foreground;
    private long pendingSeek;
    private Bitmap cover;
    private String error;
    private WifiManager.WifiLock wifi;
    private Tone tone;
    private long liveSince;
    private Journal journal;
    /** Con una sorpresa, si una emisora no conecta se prueba la siguiente. */
    private boolean hunting;
    private static final long LISTENED = 180000;
    private final Runnable listened = () -> { if (ready && live() && wantsToPlay) journal.hear(current()); };
    private final Handler main = new Handler(Looper.getMainLooper());
    /** Una emisora que no contesta no debe quedarse «conectando» para siempre. */
    private final Runnable tooSlow = () -> { if (!ready && live()) failed(); };

    private final BroadcastReceiver noisy = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) { pause(); }
    };

    @Override public void onCreate() {
        super.onCreate();
        Language.init(this);
        audio = getSystemService(AudioManager.class);
        audioSession = audio.generateAudioSessionId();
        tone = new Tone(this, audioSession);
        journal = new Journal(this);
        wifi = getApplicationContext().getSystemService(WifiManager.class).createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "alondra:radio");
        wifi.setReferenceCounted(false);
        focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN).setAudioAttributes(attributes)
                .setOnAudioFocusChangeListener(this::onFocus).build();
        NotificationChannel channel = new NotificationChannel(CHANNEL, L.t("Música en reproducción"), NotificationManager.IMPORTANCE_LOW);
        channel.setShowBadge(false);
        getSystemService(NotificationManager.class).createNotificationChannel(channel);
        session = new MediaSession(this, "Alondra");
        session.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() { play(); }
            @Override public void onPause() { pause(); }
            @Override public void onStop() { pause(); }
            @Override public void onSkipToNext() { next(); }
            @Override public void onSkipToPrevious() { previous(); }
            @Override public void onSeekTo(long pos) { seekTo(pos); }
        });
        session.setSessionActivity(openApp());
        session.setActive(true);
    }

    @Override public IBinder onBind(Intent intent) { return binder; }

    @Override public int onStartCommand(Intent intent, int flags, int id) {
        String action = intent == null ? null : intent.getAction();
        if (TOGGLE.equals(action)) toggle();
        else if (NEXT.equals(action)) next();
        else if (PREV.equals(action)) previous();
        return START_NOT_STICKY;
    }

    @Override public void onTaskRemoved(Intent root) { if (!isPlaying()) stopSelf(); }

    @Override public void onDestroy() {
        save();
        stopNoisy();
        audio.abandonAudioFocusRequest(focus);
        release();
        session.release();
        tone.release();
        super.onDestroy();
    }

    // ---- Lo que usa la pantalla ----

    void setListener(Listener l) { listener = l; }
    Track current() { return queue.current(); }
    List<Track> items() { return queue.items(); }
    int index() { return queue.index(); }
    boolean isPlaying() { return wantsToPlay; }
    boolean live() { return current() != null && current().live(); }
    boolean connecting() { return wantsToPlay && !ready; }
    Tone tone() { return tone; }
    boolean shuffle() { return queue.shuffle(); }
    int repeat() { return queue.repeat(); }
    long duration() { return current() == null || live() ? 0 : ready ? Math.max(0, player.getDuration()) : current().duration; }
    long position() { return live() ? 0 : ready ? player.getCurrentPosition() : pendingSeek; }
    AudioDeviceInfo routedDevice() { return ready && player.isPlaying() ? player.getRoutedDevice() : null; }

    /** Devuelve el último error una sola vez. */
    String takeError() { String e = error; error = null; return e; }

    void playList(List<Track> tracks, int start) {
        if (tracks.isEmpty()) return;
        hunting = false;
        queue.set(tracks, start);
        failures = 0;
        load(queue.index(), 0, true);
    }

    void playSurprise(List<Track> stations) {
        if (stations.isEmpty()) return;
        queue.setShuffle(false);
        queue.set(stations, 0);
        failures = 0;
        hunting = true;
        load(0, 0, true);
    }

    void playShuffled(List<Track> tracks) {
        if (tracks.isEmpty()) return;
        queue.setShuffle(true);
        playList(tracks, new Random().nextInt(tracks.size()));
    }

    void jump(int i) { failures = 0; load(i, 0, true); }

    void toggle() { if (wantsToPlay) pause(); else play(); }

    void play() {
        if (queue.isEmpty()) return;
        if (player == null) { load(queue.index(), pendingSeek, true); return; }
        if (audio.requestAudioFocus(focus) != AudioManager.AUDIOFOCUS_REQUEST_GRANTED) {
            error = L.t("Otra app está usando el sonido.");
            halt();
            return;
        }
        wantsToPlay = true;
        resumeAfterFocus = false;
        if (ready) player.start();
        startNoisy();
        changed();
    }

    void pause() {
        resumeAfterFocus = false;
        halt();
    }

    private void halt() {
        wantsToPlay = false;
        if (live()) release(); // En vivo no se guarda lo ya emitido: al volver se conecta de nuevo.
        else if (ready && player.isPlaying()) player.pause();
        wifi.release();
        stopNoisy();
        save();
        changed();
    }

    void next() {
        int i = queue.nextIndex(false);
        if (i >= 0) { failures = 0; load(i, 0, wantsToPlay); }
    }

    void previous() {
        if (!live() && position() > 4000) { seekTo(0); return; }
        int i = queue.previousIndex();
        if (i >= 0) { failures = 0; load(i, 0, wantsToPlay); }
    }

    void seekTo(long ms) {
        if (live()) return;
        pendingSeek = Math.max(0, ms);
        if (ready) player.seekTo(pendingSeek, MediaPlayer.SEEK_CLOSEST);
        changed();
    }

    void toggleShuffle() { queue.setShuffle(!queue.shuffle()); prepareFollowing(); save(); changed(); }
    void cycleRepeat() { queue.cycleRepeat(); prepareFollowing(); save(); changed(); }

    // ---- Reproducción ----

    private MediaPlayer newPlayer(Track t) throws Exception {
        MediaPlayer p = new MediaPlayer();
        try {
            p.setAudioSessionId(audioSession);
            p.setAudioAttributes(attributes);
            p.setWakeMode(this, PowerManager.PARTIAL_WAKE_LOCK);
            p.setDataSource(this, t.uri());
            return p;
        } catch (Exception e) {
            p.release();
            throw e;
        }
    }

    private void load(int i, long from, boolean start) {
        Track t = queue.at(i);
        if (t == null) return;
        queue.jump(i);
        release();
        pendingSeek = from;
        wantsToPlay = start;
        loadCover(t);
        try {
            player = newPlayer(t);
            player.setOnPreparedListener(p -> {
                if (p != player) return;
                ready = true;
                main.removeCallbacks(tooSlow);
                hunting = false;
                if (live()) {
                    if (!current().why.isEmpty()) journal.offer(current().station);
                    main.postDelayed(listened, LISTENED);
                }
                liveSince = android.os.SystemClock.elapsedRealtime();
                if (pendingSeek > 0) p.seekTo(pendingSeek, MediaPlayer.SEEK_CLOSEST);
                if (!live()) failures = 0;
                if (wantsToPlay) play(); else changed();
                prepareFollowing();
            });
            listen(player);
            player.prepareAsync();
            if (t.live()) { wifi.acquire(); main.postDelayed(tooSlow, hunting ? 10000 : 20000); } else wifi.release();
        } catch (Exception e) {
            failed();
            return;
        }
        save();
        changed();
    }

    private void listen(MediaPlayer p) {
        p.setOnCompletionListener(done -> { if (done == player) finished(); });
        p.setOnErrorListener((bad, what, extra) -> {
            if (bad == player) failed();
            else if (bad == following) dropFollowing();
            return true;
        });
    }

    /** Deja lista la canción siguiente para pasar sin silencio entre pistas. */
    private void prepareFollowing() {
        dropFollowing();
        if (!ready || live()) return;
        int i = queue.nextIndex(true);
        Track t = queue.at(i);
        if (t == null) return;
        try {
            MediaPlayer p = newPlayer(t);
            following = p;
            followingIndex = i;
            p.setOnPreparedListener(x -> {
                if (x != following || !ready) return;
                try {
                    player.setNextMediaPlayer(x);
                    followingReady = true;
                } catch (IllegalStateException e) {
                    dropFollowing();
                }
            });
            listen(p);
            p.prepareAsync();
        } catch (Exception e) {
            dropFollowing();
        }
    }

    private void dropFollowing() {
        if (following == null) return;
        if (followingReady && ready) {
            try { player.setNextMediaPlayer(null); } catch (IllegalStateException ignored) { }
        }
        following.release();
        following = null;
        followingReady = false;
        followingIndex = -1;
    }

    private void finished() {
        if (live()) { // Se cortó la emisión: se reintenta un par de veces.
            if (ready && android.os.SystemClock.elapsedRealtime() - liveSince > 60000) failures = 0;
            if (++failures <= 2) { int f = failures; load(queue.index(), 0, true); failures = f; } else failed();
            return;
        }
        if (following != null && followingReady) {
            MediaPlayer old = player;
            player = following;
            queue.jump(followingIndex);
            following = null;
            followingReady = false;
            followingIndex = -1;
            old.release();
            pendingSeek = 0;
            loadCover(queue.current());
            prepareFollowing();
            save();
            changed();
            return;
        }
        int i = queue.nextIndex(true);
        if (i >= 0) {
            load(i, 0, true);
        } else {
            load(queue.index(), 0, false);
            pause();
        }
    }

    private void failed() {
        Track t = queue.current();
        error = t != null && t.live() ? L.t("No se pudo conectar con «{0}».", t.title) : L.t("No se pudo reproducir «{0}».", t == null ? "…" : t.title);
        if (hunting && wantsToPlay && queue.at(queue.index() + 1) != null) {
            error = null;
            load(queue.index() + 1, 0, true);
            return;
        }
        hunting = false;
        if (t != null && t.live()) { release(); halt(); return; }
        boolean keep = wantsToPlay;
        release();
        failures++;
        int i = queue.nextIndex(false);
        if (keep && i >= 0 && i != queue.index() && failures < Math.min(5, queue.items().size())) load(i, 0, true);
        else halt();
    }

    private void release() {
        dropFollowing();
        ready = false;
        main.removeCallbacks(tooSlow);
        main.removeCallbacks(listened);
        if (player != null) player.release();
        player = null;
    }

    private void onFocus(int change) {
        if (change == AudioManager.AUDIOFOCUS_GAIN) {
            if (resumeAfterFocus) play();
        } else if (change == AudioManager.AUDIOFOCUS_LOSS) {
            pause();
        } else if (change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) {
            boolean was = wantsToPlay;
            halt();
            resumeAfterFocus = was;
        }
    }

    private void startNoisy() {
        if (noisyRegistered) return;
        registerReceiver(noisy, new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY));
        noisyRegistered = true;
    }

    private void stopNoisy() {
        if (noisyRegistered) unregisterReceiver(noisy);
        noisyRegistered = false;
    }

    // ---- Estado visible fuera de la app ----

    private void loadCover(Track t) {
        cover = null;
        if (t != null) Art.load(this, t, 512, b -> { if (t == queue.current()) { cover = b; changed(); } });
    }

    private void changed() {
        Track t = current();
        session.setPlaybackState(new PlaybackState.Builder()
                .setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE
                        | PlaybackState.ACTION_STOP | PlaybackState.ACTION_SKIP_TO_NEXT
                        | PlaybackState.ACTION_SKIP_TO_PREVIOUS | (live() ? 0 : PlaybackState.ACTION_SEEK_TO))
                .setState(t == null ? PlaybackState.STATE_NONE : live() && connecting() ? PlaybackState.STATE_BUFFERING : wantsToPlay ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED,
                        position(), wantsToPlay ? 1f : 0f).build());
        if (t != null) {
            MediaMetadata.Builder m = new MediaMetadata.Builder()
                    .putString(MediaMetadata.METADATA_KEY_TITLE, t.title)
                    .putString(MediaMetadata.METADATA_KEY_ARTIST, t.artist)
                    .putString(MediaMetadata.METADATA_KEY_ALBUM, t.album)
                    .putLong(MediaMetadata.METADATA_KEY_DURATION, duration());
            if (cover != null) m.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, cover);
            session.setMetadata(m.build());
            if (wantsToPlay) {
                try {
                    if (!foreground) startForegroundService(new Intent(this, PlayerService.class));
                    startForeground(NOTE, notification(t));
                    foreground = true;
                } catch (IllegalStateException e) {
                    // Android 12+ puede negarlo si Alondra vuelve a sonar sola en segundo plano; se reintenta al siguiente cambio.
                    android.util.Log.w("Alondra", "Sin primer plano", e);
                }
            } else if (foreground) {
                stopForeground(false);
                foreground = false;
                getSystemService(NotificationManager.class).notify(NOTE, notification(t));
            }
        }
        if (listener != null) listener.onPlayerChanged();
    }

    private PendingIntent openApp() {
        return PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
    }

    private Notification.Action action(int icon, String label, String name) {
        return new Notification.Action.Builder(Icon.createWithResource(this, icon), label,
                PendingIntent.getService(this, 0, new Intent(this, PlayerService.class).setAction(name), PendingIntent.FLAG_IMMUTABLE)).build();
    }

    private Notification notification(Track t) {
        return new Notification.Builder(this, CHANNEL)
                .setSmallIcon(R.drawable.ic_aviso)
                .setContentTitle(t.title).setContentText(t.artist).setSubText(t.album)
                .setLargeIcon(cover).setColor(Ui.ACCENT).setContentIntent(openApp())
                .setVisibility(Notification.VISIBILITY_PUBLIC).setShowWhen(false).setOngoing(wantsToPlay)
                .addAction(action(R.drawable.ic_prev, L.t("Anterior"), PREV))
                .addAction(wantsToPlay ? action(R.drawable.ic_pause, L.t("Pausar"), TOGGLE) : action(R.drawable.ic_play, L.t("Reproducir"), TOGGLE))
                .addAction(action(R.drawable.ic_next, L.t("Siguiente"), NEXT))
                .setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken()).setShowActionsInCompactView(0, 1, 2))
                .build();
    }

    // ---- «Seguir escuchando» ----

    private void save() {
        if (queue.isEmpty() || live()) return;
        StringBuilder ids = new StringBuilder();
        for (Track t : queue.items()) ids.append(ids.length() == 0 ? "" : ",").append(t.id);
        getSharedPreferences("cola", MODE_PRIVATE).edit().putString("ids", ids.toString()).putInt("i", queue.index())
                .putLong("pos", position()).putBoolean("mezcla", queue.shuffle()).putInt("repite", queue.repeat()).apply();
    }

    void restore(List<Track> songs) {
        if (!queue.isEmpty() || songs.isEmpty()) return;
        SharedPreferences p = getSharedPreferences("cola", MODE_PRIVATE);
        String saved = p.getString("ids", "");
        if (saved.isEmpty()) return;
        Map<Long, Track> byId = new HashMap<>();
        for (Track t : songs) byId.put(t.id, t);
        List<Track> list = new ArrayList<>();
        int wanted = p.getInt("i", 0), start = 0, n = 0;
        boolean found = false;
        for (String id : saved.split(",")) {
            Track t = byId.get(Long.parseLong(id));
            if (n++ == wanted && t != null) { start = list.size(); found = true; }
            if (t != null) list.add(t);
        }
        if (list.isEmpty()) return;
        queue.restore(list, start, p.getBoolean("mezcla", false), p.getInt("repite", 0));
        pendingSeek = found ? p.getLong("pos", 0) : 0;
        loadCover(queue.current());
        changed();
    }
}
