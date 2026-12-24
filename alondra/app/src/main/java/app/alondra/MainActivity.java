package app.alondra;

import android.Manifest;
import android.app.Activity;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.ServiceConnection;
import android.content.pm.PackageManager;
import android.database.ContentObserver;
import android.graphics.Point;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import android.os.BatteryManager;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.StatFs;
import android.provider.MediaStore;
import android.provider.Settings;
import android.text.Editable;
import android.text.InputType;
import android.text.TextWatcher;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.widget.BaseAdapter;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.GridView;
import android.widget.ListView;
import android.widget.SeekBar;
import android.widget.TextView;
import android.widget.Toast;

import java.io.File;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class MainActivity extends Activity implements PlayerService.Listener {
    private static final int HOME = 0, LIBRARY = 1, SOUND = 2, NOW = 3, QUEUE = 4;
    private static final String SPOTIFY = "com.spotify.music", YOUTUBE = "com.google.android.apps.youtube.music";

    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final FrameLayout[] pages = new FrameLayout[5];
    private int page = HOME, before = HOME;
    private PlayerService player;
    private Library library = Library.empty();
    private boolean scanned, bound;

    // Inicio
    private TextView status, homeHint, homeTitle, homeSub, spotifySub, youtubeSub, batteryWord, storageName, storageWord;
    private Widgets.Cover homeCover;
    private Widgets.Pill homePlay;
    private Widgets.Bar batteryBar, storageBar;
    // Biblioteca
    private int tab;
    private Library.Group detail;
    private String filter = "";
    private TextView libraryTitle, empty, miniTitle, miniSub;
    private Button emptyAction;
    private Widgets.Icon libraryBack, find, miniPlay;
    private EditText search;
    private FrameLayout tabs, detailActions, mini;
    private final Button[] tabButtons = new Button[4];
    private GridView grid;
    private ListView list;
    private Widgets.Cover miniCover;
    private final Groups albumAdapter = new Groups(true), groupAdapter = new Groups(false);
    private final Songs songAdapter = new Songs(), queueAdapter = new Songs();
    // Reproduciendo
    private Widgets.Backdrop vitral;
    private TextView nowTitle, nowArtist, elapsed, total, quality, route;
    private Widgets.Whip whip;
    private Widgets.Pill nowPlay;
    private Widgets.Icon shuffle, repeat;
    private long nowId = -1;
    private boolean dragging;
    // Sonido
    private final TextView[] outputWords = new TextView[4];
    private Widgets.Volume volume;
    private TextView volumeWord;
    private ListView queueList;

    private final Runnable tick = new Runnable() {
        @Override public void run() {
            showPosition();
            if (player != null && player.isPlaying()) main.postDelayed(this, 500);
        }
    };
    private final Runnable rescan = this::scan;
    private final ContentObserver changes = new ContentObserver(main) {
        @Override public void onChange(boolean self) { main.removeCallbacks(rescan); main.postDelayed(rescan, 1500); }
    };
    private final BroadcastReceiver system = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) { showSystem(); }
    };
    private final ServiceConnection connection = new ServiceConnection() {
        @Override public void onServiceConnected(ComponentName n, IBinder b) {
            player = ((PlayerService.LocalBinder) b).service();
            player.setListener(MainActivity.this);
            player.restore(library.songs);
            onPlayerChanged();
        }
        @Override public void onServiceDisconnected(ComponentName n) { player = null; }
    };

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        setVolumeControlStream(AudioManager.STREAM_MUSIC);
        Point size = new Point();
        getWindowManager().getDefaultDisplay().getRealSize(size);
        Ui.init(this, size.x, size.y);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Ui.BG);
        FrameLayout stage = new FrameLayout(this);
        root.addView(stage, new FrameLayout.LayoutParams(Ui.px(Ui.W), Ui.px(Ui.H), Gravity.CENTER));
        for (int i = 0; i < pages.length; i++) {
            pages[i] = new FrameLayout(this);
            pages[i].setVisibility(i == page ? View.VISIBLE : View.GONE);
            stage.addView(pages[i], new FrameLayout.LayoutParams(-1, -1));
        }
        buildHome(pages[HOME]);
        buildLibrary(pages[LIBRARY]);
        buildSound(pages[SOUND]);
        buildNow(pages[NOW]);
        buildQueue(pages[QUEUE]);
        setContentView(root);
        if (!allowed()) requestPermissions(new String[]{Manifest.permission.READ_EXTERNAL_STORAGE}, 1);
    }

    @Override protected void onStart() {
        super.onStart();
        bound = bindService(new Intent(this, PlayerService.class), connection, BIND_AUTO_CREATE);
        IntentFilter f = new IntentFilter(Intent.ACTION_BATTERY_CHANGED);
        f.addAction(AudioManager.ACTION_HEADSET_PLUG);
        f.addAction("android.media.VOLUME_CHANGED_ACTION");
        registerReceiver(system, f);
        getSystemService(AudioManager.class).registerAudioDeviceCallback(devices, main);
        getContentResolver().registerContentObserver(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, true, changes);
        scan();
        showSystem();
    }

    @Override protected void onStop() {
        super.onStop();
        main.removeCallbacks(tick);
        main.removeCallbacks(rescan);
        unregisterReceiver(system);
        getSystemService(AudioManager.class).unregisterAudioDeviceCallback(devices);
        getContentResolver().unregisterContentObserver(changes);
        if (player != null) player.setListener(null);
        if (bound) unbindService(connection);
        bound = false;
        player = null;
    }

    @Override protected void onDestroy() { worker.shutdown(); super.onDestroy(); }

    @Override public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus) getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }

    @Override public void onRequestPermissionsResult(int code, String[] names, int[] results) { scan(); }

    @Override public void onBackPressed() {
        if (page == LIBRARY && search.getVisibility() == View.VISIBLE) closeSearch();
        else if (page == LIBRARY && detail != null) openGroup(null);
        else if (page == QUEUE) go(NOW);
        else if (page == NOW) go(before);
        else if (page != HOME) go(HOME);
        else moveTaskToBack(true);
    }

    private final android.media.AudioDeviceCallback devices = new android.media.AudioDeviceCallback() {
        @Override public void onAudioDevicesAdded(AudioDeviceInfo[] d) { showSystem(); }
        @Override public void onAudioDevicesRemoved(AudioDeviceInfo[] d) { showSystem(); }
    };

    private boolean allowed() { return checkSelfPermission(Manifest.permission.READ_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED; }

    private void scan() {
        if (!allowed()) { showLibrary(); return; }
        worker.execute(() -> {
            Library found;
            try { found = Library.scan(this); } catch (RuntimeException e) { found = Library.empty(); }
            Library done = found;
            main.post(() -> {
                library = done;
                scanned = true;
                if (player != null) player.restore(library.songs);
                showLibrary();
            });
        });
    }

    private void go(int next) {
        if (next == page) return;
        if (next == NOW && page != QUEUE) before = page;
        hideKeyboard();
        pages[page].setVisibility(View.GONE);
        pages[next].setVisibility(View.VISIBLE);
        page = next;
        if (next == QUEUE) { showQueue(); if (player != null) queueList.setSelection(Math.max(0, player.index() - 2)); }
        if (next == HOME || next == SOUND) showSystem();
        showPosition();
    }

    // ---- Construcción de pantallas ----

    private void nav(FrameLayout p, int on) {
        String[] names = {"Inicio", "Biblioteca", "Sonido"}, icons = {Widgets.HOME, Widgets.LIBRARY, Widgets.SOUND};
        for (int i = 0; i < 3; i++) {
            int target = i, color = i == on ? Ui.ACCENT : Ui.MUTED;
            FrameLayout item = new FrameLayout(this);
            item.setBackground(Ui.touch(16));
            item.setContentDescription(names[i]);
            item.setSelected(i == on);
            item.setOnClickListener(v -> { if (target == LIBRARY && page == LIBRARY && detail != null) openGroup(null); else go(target); });
            Widgets.Icon icon = new Widgets.Icon(this, icons[i], names[i], color, 22, false);
            icon.setClickable(false);
            icon.setFocusable(false);
            icon.setBackground(null);
            icon.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
            Ui.put(item, icon, 31, 5, 22, 22);
            TextView t = Ui.put(item, Ui.text(this, names[i], 12, i == on ? 600 : 500, color, Gravity.CENTER_HORIZONTAL), 0, 30, 84, 18);
            t.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
            Ui.put(p, item, 40 + 98 * i, 662, 84, 52);
        }
    }

    private FrameLayout source(FrameLayout p, String name, float x, float y, View.OnClickListener open) {
        FrameLayout f = new FrameLayout(this);
        f.setBackground(Ui.touch(14));
        f.setOnClickListener(open);
        Ui.put(f, Ui.text(this, name, 16, 600, Ui.LINE, Gravity.CENTER_HORIZONTAL), 0, 9, 138, 21);
        return Ui.put(p, f, x, y, 138, 58);
    }

    private TextView sub(FrameLayout f, String s) {
        return Ui.put(f, Ui.text(this, s, 12, 400, Ui.MUTED, Gravity.CENTER_HORIZONTAL), 0, 32, 138, 17);
    }

    private void buildHome(FrameLayout p) {
        Ui.put(p, new Widgets.Backdrop(this, Widgets.Backdrop.ARCH), 0, 0, 360, 760);
        Ui.put(p, new Widgets.Emblem(this), 114, 44, 132, 66);
        TextView name = Ui.text(this, "Alondra", 62, 500, Ui.LINE, Gravity.CENTER_HORIZONTAL);
        name.setTypeface(Ui.serif());
        name.setEllipsize(null);
        Ui.put(p, name, 30, 106, 300, 78);
        status = Ui.put(p, Ui.text(this, "", 14, 600, Ui.LINE, Gravity.CENTER_HORIZONTAL), 40, 188, 280, 20);
        homeCover = Ui.put(p, new Widgets.Cover(this, 62, 72, 5), 42, 234, 72, 82);
        homeCover.setContentDescription("Abrir lo que suena");
        homeCover.setOnClickListener(v -> openNow());
        homeHint = Ui.put(p, Ui.text(this, "", 12, 400, Ui.MUTED, Gravity.START), 128, 246, 122, 16);
        homeTitle = Ui.put(p, Ui.text(this, "", 17, 600, Ui.TEXT, Gravity.START), 128, 264, 122, 23);
        homeSub = Ui.put(p, Ui.text(this, "", 13, 400, Ui.MUTED, Gravity.START), 128, 288, 122, 18);
        homePlay = Ui.put(p, new Widgets.Pill(this, 68, 48, 22), 256, 251, 68, 52);
        homePlay.setOnClickListener(v -> playSomething());
        View rule = new View(this);
        rule.setBackgroundColor(Ui.COPPER);
        Ui.put(p, rule, 179.5f, 358, 1, 112);
        sub(source(p, "Mi música", 36, 350, v -> { tabTo(0); go(LIBRARY); }), "En el teléfono");
        spotifySub = sub(source(p, "Spotify", 186, 350, v -> openApp(SPOTIFY, "Spotify")), "");
        youtubeSub = sub(source(p, "YouTube Music", 36, 420, v -> openApp(YOUTUBE, "YouTube Music")), "");
        FrameLayout bluetooth = source(p, "Bluetooth", 186, 420, v -> openBluetooth());
        sub(bluetooth, "Audífonos y parlantes");
        Ui.put(p, Ui.text(this, "Batería", 13, 600, Ui.TEXT, Gravity.START), 48, 512, 110, 17);
        batteryWord = Ui.put(p, Ui.text(this, "", 13, 600, Ui.LINE, Gravity.END), 158, 512, 160, 17);
        batteryBar = Ui.put(p, new Widgets.Bar(this), 47, 533, 272, 14);
        storageName = Ui.put(p, Ui.text(this, "", 13, 600, Ui.TEXT, Gravity.START), 48, 562, 130, 17);
        storageWord = Ui.put(p, Ui.text(this, "", 13, 600, Ui.LINE, Gravity.END), 168, 562, 150, 17);
        storageBar = Ui.put(p, new Widgets.Bar(this), 47, 583, 272, 14);
        nav(p, HOME);
    }

    private void buildLibrary(FrameLayout p) {
        Ui.put(p, new Widgets.Backdrop(this, Widgets.Backdrop.OCTAGON), 0, 0, 360, 760);
        libraryBack = Ui.put(p, new Widgets.Icon(this, Widgets.BACK, "Volver", Ui.LINE, 24, false), 18, 30, 48, 48);
        libraryBack.setOnClickListener(v -> openGroup(null));
        libraryTitle = Ui.put(p, Ui.text(this, "", 26, 600, Ui.LINE, Gravity.START), 32, 36, 250, 36);
        search = new EditText(this);
        search.setTextSize(android.util.TypedValue.COMPLEX_UNIT_PX, Ui.px(17));
        search.setTypeface(libraryTitle.getTypeface());
        search.setTextColor(Ui.TEXT);
        search.setHintTextColor(Ui.MUTED);
        search.setHint("Canción, artista o álbum");
        search.setSingleLine(true);
        search.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        search.setImeOptions(EditorInfo.IME_ACTION_SEARCH | EditorInfo.IME_FLAG_NO_EXTRACT_UI);
        search.setOnEditorActionListener((v, a, e) -> { hideKeyboard(); return true; });
        search.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int a, int b, int c) { }
            @Override public void onTextChanged(CharSequence s, int a, int b, int c) { }
            @Override public void afterTextChanged(Editable s) { filter = s.toString(); showLibrary(); }
        });
        search.setVisibility(View.GONE);
        Ui.put(p, search, 28, 28, 256, 52);
        find = Ui.put(p, new Widgets.Icon(this, Widgets.FIND, "Buscar", Ui.LINE, 24, false), 290, 30, 48, 48);
        find.setOnClickListener(v -> { if (search.getVisibility() == View.VISIBLE) closeSearch(); else openSearch(); });
        tabs = Ui.put(p, new FrameLayout(this), 28, 82, 304, 46);
        String[] names = {"Álbumes", "Artistas", "Canciones", "Carpetas"};
        for (int i = 0; i < 4; i++) {
            int target = i;
            Button b = new Button(this) {
                @Override protected void onDraw(android.graphics.Canvas c) {
                    super.onDraw(c);
                    if (isSelected()) c.drawRect(Ui.px(4), getHeight() - Ui.px(2), getWidth() - Ui.px(4), getHeight(), Curves.fill(Ui.ACCENT));
                }
            };
            b.setText(names[i]);
            b.setAllCaps(false);
            b.setTextSize(android.util.TypedValue.COMPLEX_UNIT_PX, 14 * Ui.scale);
            b.setPadding(0, 0, 0, 0);
            b.setMinWidth(0);
            b.setMinimumWidth(0);
            b.setBackground(Ui.touch(8));
            b.setStateListAnimator(null);
            b.setOnClickListener(v -> tabTo(target));
            tabButtons[i] = Ui.put(tabs, b, 76 * i, 0, 76, 44);
        }
        detailActions = Ui.put(p, new FrameLayout(this), 32, 84, 296, 46);
        Button all = Ui.put(detailActions, Widgets.outline(this, "Reproducir todo", true), 0, 0, 143, 44);
        all.setOnClickListener(v -> { if (player != null && detail != null) { player.playList(detail.tracks, 0); openNow(); } });
        Button mix = Ui.put(detailActions, Widgets.outline(this, "Aleatorio", false), 153, 0, 143, 44);
        mix.setOnClickListener(v -> { if (player != null && detail != null) { player.playShuffled(detail.tracks); openNow(); } });
        grid = new GridView(this);
        grid.setNumColumns(2);
        grid.setHorizontalSpacing(Ui.px(16));
        grid.setVerticalSpacing(Ui.px(18));
        grid.setSelector(Ui.touch(12));
        grid.setVerticalScrollBarEnabled(false);
        grid.setAdapter(albumAdapter);
        grid.setOnItemClickListener((a, v, i, id) -> openGroup(albumAdapter.items.get(i)));
        Ui.put(p, grid, 32, 144, 296, 428);
        list = Ui.put(p, plainList(), 26, 138, 308, 436);
        list.setOnItemClickListener((a, v, i, id) -> {
            if (list.getAdapter() == groupAdapter) openGroup(groupAdapter.items.get(i));
            else if (player != null) { hideKeyboard(); player.playList(songAdapter.items, i); openNow(); }
        });
        empty = Ui.text(this, "", 15, 400, Ui.MUTED, Gravity.CENTER_HORIZONTAL);
        empty.setSingleLine(false);
        empty.setLineSpacing(0, 1.25f);
        Ui.put(p, empty, 48, 220, 264, 130);
        emptyAction = Ui.put(p, Widgets.outline(this, "Permitir acceso a la música", true), 60, 366, 240, 46);
        emptyAction.setOnClickListener(v -> askPermission());
        mini = Ui.put(p, new FrameLayout(this), 28, 578, 304, 72);
        for (int i = 0; i < 2; i++) {
            View rule = new View(this);
            rule.setBackgroundColor(Ui.COPPER);
            Ui.put(mini, rule, 0, i * 70, 304, 1);
        }
        FrameLayout body = Ui.put(mini, new FrameLayout(this), 0, 2, 252, 67);
        body.setBackground(Ui.touch(8));
        body.setOnClickListener(v -> openNow());
        miniCover = Ui.put(body, new Widgets.Cover(this, 38, 46, 4), 0, 7, 46, 54);
        miniTitle = Ui.put(body, Ui.text(this, "", 14, 600, Ui.TEXT, Gravity.START), 58, 14, 190, 19);
        miniSub = Ui.put(body, Ui.text(this, "", 12, 400, Ui.MUTED, Gravity.START), 58, 35, 190, 17);
        miniPlay = Ui.put(mini, new Widgets.Icon(this, Widgets.PLAY, "Reproducir", Ui.ACCENT, 26, true), 254, 11, 48, 48);
        miniPlay.setOnClickListener(v -> { if (player != null) player.toggle(); });
        nav(p, LIBRARY);
        tabTo(0);
    }

    private ListView plainList() {
        ListView l = new ListView(this);
        l.setDivider(null);
        l.setSelector(Ui.touch(10));
        l.setVerticalScrollBarEnabled(false);
        l.setFastScrollEnabled(false);
        return l;
    }

    private void buildNow(FrameLayout p) {
        vitral = Ui.put(p, new Widgets.Backdrop(this, Widgets.Backdrop.VITRAL), 0, 0, 360, 760);
        Ui.put(p, new Widgets.Icon(this, Widgets.BACK, "Volver", Ui.LINE, 24, false), 6, 6, 48, 48).setOnClickListener(v -> onBackPressed());
        Ui.put(p, new Widgets.Icon(this, Widgets.LIST, "Ver la cola", Ui.LINE, 24, false), 306, 6, 48, 48).setOnClickListener(v -> go(QUEUE));
        nowTitle = Ui.put(p, Ui.text(this, "", 25, 600, Ui.TEXT, Gravity.CENTER_HORIZONTAL), 32, 426, 296, 34);
        nowArtist = Ui.put(p, Ui.text(this, "", 15, 400, Ui.MUTED, Gravity.CENTER_HORIZONTAL), 32, 460, 296, 21);
        whip = Ui.put(p, new Widgets.Whip(this), 32, 488, 296, 48);
        whip.setContentDescription("Avance de la canción");
        whip.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override public void onProgressChanged(SeekBar s, int v, boolean user) {
                if (!user || player == null) return;
                elapsed.setText(Track.time(player.duration() * v / s.getMax()));
                if (!dragging) player.seekTo(player.duration() * v / s.getMax());
            }
            @Override public void onStartTrackingTouch(SeekBar s) { dragging = true; }
            @Override public void onStopTrackingTouch(SeekBar s) {
                dragging = false;
                if (player != null) player.seekTo(player.duration() * s.getProgress() / s.getMax());
            }
        });
        elapsed = Ui.put(p, Ui.text(this, "", 13, 600, Ui.MUTED, Gravity.START), 32, 540, 100, 18);
        total = Ui.put(p, Ui.text(this, "", 13, 600, Ui.MUTED, Gravity.END), 228, 540, 100, 18);
        elapsed.setFontFeatureSettings("tnum");
        total.setFontFeatureSettings("tnum");
        shuffle = Ui.put(p, new Widgets.Icon(this, Widgets.SHUFFLE, "", Ui.MUTED, 24, false), 24, 580, 48, 48);
        shuffle.setOnClickListener(v -> { if (player != null) { player.toggleShuffle(); say(player.shuffle() ? "Aleatorio activado" : "Aleatorio desactivado"); } });
        Ui.put(p, new Widgets.Icon(this, Widgets.PREVIOUS, "Anterior", Ui.LINE, 28, true), 76, 580, 48, 48).setOnClickListener(v -> { if (player != null) player.previous(); });
        nowPlay = Ui.put(p, new Widgets.Pill(this, 104, 64, 30), 128, 572, 104, 68);
        nowPlay.setOnClickListener(v -> { if (player != null) player.toggle(); });
        Ui.put(p, new Widgets.Icon(this, Widgets.NEXT, "Siguiente", Ui.LINE, 28, true), 236, 580, 48, 48).setOnClickListener(v -> { if (player != null) player.next(); });
        repeat = Ui.put(p, new Widgets.Icon(this, Widgets.REPEAT, "", Ui.MUTED, 24, false), 288, 580, 48, 48);
        repeat.setOnClickListener(v -> {
            if (player == null) return;
            player.cycleRepeat();
            say(player.repeat() == PlayQueue.REPEAT_ALL ? "Repetir todo" : player.repeat() == PlayQueue.REPEAT_ONE ? "Repetir esta canción" : "Sin repetir");
        });
        quality = Ui.put(p, Ui.text(this, "", 13, 400, Ui.MUTED, Gravity.CENTER_HORIZONTAL), 60, 662, 240, 20);
        route = Ui.put(p, Ui.text(this, "", 13, 400, Ui.MUTED, Gravity.CENTER_HORIZONTAL), 60, 682, 240, 20);
    }

    private void buildQueue(FrameLayout p) {
        Ui.put(p, new Widgets.Backdrop(this, Widgets.Backdrop.OCTAGON), 0, 0, 360, 760);
        Ui.put(p, new Widgets.Icon(this, Widgets.BACK, "Volver", Ui.LINE, 24, false), 18, 30, 48, 48).setOnClickListener(v -> go(NOW));
        Ui.put(p, Ui.text(this, "En cola", 26, 600, Ui.LINE, Gravity.START), 68, 36, 260, 36);
        queueList = Ui.put(p, plainList(), 26, 92, 308, 636);
        queueList.setAdapter(queueAdapter);
        queueList.setOnItemClickListener((a, v, i, id) -> { if (player != null) player.jump(i); });
    }

    private void buildSound(FrameLayout p) {
        Ui.put(p, new Widgets.Backdrop(this, Widgets.Backdrop.OCTAGON), 0, 0, 360, 760);
        Ui.put(p, Ui.text(this, "Sonido", 26, 600, Ui.LINE, Gravity.START), 32, 36, 296, 36);
        Ui.put(p, Ui.text(this, "Salida", 13, 400, Ui.MUTED, Gravity.START), 32, 88, 200, 18);
        String[][] rows = {{"DAC USB", "Por el puerto Micro-USB"}, {"Audífonos o parlante", "Conector de 3.5 mm"},
                {"Bluetooth", "Audífonos o parlante inalámbrico"}, {"Parlante del teléfono", "Cuando no hay nada conectado"}};
        for (int i = 0; i < 4; i++) {
            float y = 112 + 60 * i;
            Ui.put(p, Ui.text(this, rows[i][0], 15, 600, Ui.TEXT, Gravity.START), 32, y + 8, 200, 21);
            Ui.put(p, Ui.text(this, rows[i][1], 12, 400, Ui.MUTED, Gravity.START), 32, y + 30, 210, 17);
            outputWords[i] = Ui.put(p, Ui.text(this, "", 13, 600, Ui.MUTED, Gravity.END), 218, y + 16, 110, 20);
            View rule = new View(this);
            rule.setBackgroundColor(Ui.TRACK);
            Ui.put(p, rule, 32, y + 59, 296, 1);
        }
        Button bt = Ui.put(p, Widgets.outline(this, "Conectar por Bluetooth", true), 32, 372, 296, 46);
        bt.setOnClickListener(v -> openBluetooth());
        Ui.put(p, Ui.text(this, "Volumen", 13, 600, Ui.TEXT, Gravity.START), 32, 452, 120, 18);
        volumeWord = Ui.put(p, Ui.text(this, "", 13, 600, Ui.LINE, Gravity.END), 158, 452, 170, 18);
        volume = Ui.put(p, new Widgets.Volume(this), 24, 472, 312, 48);
        volume.setContentDescription("Volumen de la música");
        volume.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override public void onProgressChanged(SeekBar s, int v, boolean user) {
                if (user) getSystemService(AudioManager.class).setStreamVolume(AudioManager.STREAM_MUSIC, v, 0);
                showVolume();
            }
            @Override public void onStartTrackingTouch(SeekBar s) { }
            @Override public void onStopTrackingTouch(SeekBar s) { }
        });
        nav(p, SOUND);
    }

    // ---- Acciones ----

    private void say(String s) { Toast.makeText(this, s, Toast.LENGTH_SHORT).show(); }

    private void openNow() { if (player != null && player.current() != null) go(NOW); }

    private void playSomething() {
        if (player == null) return;
        if (player.current() != null) player.toggle();
        else if (!library.songs.isEmpty()) player.playShuffled(library.songs);
        else go(LIBRARY);
    }

    private void askPermission() {
        if (shouldShowRequestPermissionRationale(Manifest.permission.READ_EXTERNAL_STORAGE))
            requestPermissions(new String[]{Manifest.permission.READ_EXTERNAL_STORAGE}, 1);
        else startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, android.net.Uri.fromParts("package", getPackageName(), null)));
    }

    private boolean installed(String name) { return getPackageManager().getLaunchIntentForPackage(name) != null; }

    private void openApp(String name, String label) {
        Intent i = getPackageManager().getLaunchIntentForPackage(name);
        if (i == null) say(label + " todavía no está instalada."); else startActivity(i);
    }

    private void openBluetooth() {
        try { startActivity(new Intent(Settings.ACTION_BLUETOOTH_SETTINGS)); }
        catch (android.content.ActivityNotFoundException e) { startActivity(new Intent(Settings.ACTION_SETTINGS)); }
    }

    private void tabTo(int i) { tab = i; detail = null; showLibrary(); grid.setSelection(0); list.setSelection(0); }

    private void openGroup(Library.Group g) { detail = g; showLibrary(); if (g != null) list.setSelection(0); }

    private void openSearch() {
        search.setVisibility(View.VISIBLE);
        search.requestFocus();
        getSystemService(InputMethodManager.class).showSoftInput(search, InputMethodManager.SHOW_IMPLICIT);
        showLibrary();
    }

    private void closeSearch() { hideKeyboard(); search.setVisibility(View.GONE); search.setText(""); showLibrary(); }

    private void hideKeyboard() { getSystemService(InputMethodManager.class).hideSoftInputFromWindow(pages[page].getWindowToken(), 0); }

    // ---- Datos en pantalla ----

    @Override public void onPlayerChanged() {
        if (player == null) return;
        Track t = player.current();
        boolean playing = player.isPlaying();
        homePlay.set(playing);
        nowPlay.set(playing);
        miniPlay.set(playing ? Widgets.PAUSE : Widgets.PLAY, playing ? "Pausar" : "Reproducir", Ui.ACCENT);
        homeHint.setText(t == null ? "Tu música" : playing ? "Suena ahora" : "Seguir escuchando");
        homeTitle.setText(t == null ? "Elige algo" : t.title);
        homeSub.setText(t == null ? "o pulsa reproducir" : t.album);
        homeCover.show(t);
        miniCover.show(t);
        mini.setVisibility(t == null ? View.INVISIBLE : View.VISIBLE);
        shuffle.set(Widgets.SHUFFLE, player.shuffle() ? "Aleatorio, activado" : "Aleatorio, desactivado", player.shuffle() ? Ui.ACCENT : Ui.MUTED);
        int r = player.repeat();
        repeat.set(r == PlayQueue.REPEAT_ONE ? Widgets.REPEAT_ONE : Widgets.REPEAT,
                r == PlayQueue.REPEAT_OFF ? "Repetir, desactivado" : r == PlayQueue.REPEAT_ALL ? "Repetir todo" : "Repetir esta canción", r == PlayQueue.REPEAT_OFF ? Ui.MUTED : Ui.ACCENT);
        if (t != null) {
            nowTitle.setText(t.title);
            nowArtist.setText(t.artist + " · " + t.album);
            miniTitle.setText(t.title);
            if (nowId != t.id) {
                nowId = t.id;
                quality.setText("");
                vitral.setCover(null);
                Art.load(this, t, 640, b -> { if (nowId == t.id) vitral.setCover(b); });
                describe(t);
            }
        }
        if (page == QUEUE) showQueue();
        songAdapter.notifyDataSetChanged();
        showOutput();
        main.removeCallbacks(tick);
        tick.run();
        String problem = player.takeError();
        if (problem != null) say(problem);
    }

    private void showPosition() {
        if (player == null || player.current() == null) return;
        long at = player.position(), end = player.duration();
        if (!dragging) {
            elapsed.setText(Track.time(at));
            whip.setProgress(end <= 0 ? 0 : (int) (at * whip.getMax() / end));
        }
        total.setText(Track.time(end));
        miniSub.setText(player.current().artist + " · " + Track.time(at));
    }

    /** Formato real del archivo: lo dice el propio archivo, no el nombre. */
    private void describe(Track t) {
        worker.execute(() -> {
            String text = "";
            MediaExtractor x = new MediaExtractor();
            try {
                x.setDataSource(this, t.uri(), null);
                MediaFormat f = x.getTrackFormat(0);
                String mime = f.getString(MediaFormat.KEY_MIME);
                String name = mime == null ? "" : mime.contains("flac") ? "FLAC" : mime.contains("mpeg") ? "MP3" : mime.contains("mp4a") ? "AAC"
                        : mime.contains("vorbis") ? "OGG" : mime.contains("opus") ? "OPUS" : mime.contains("raw") ? "WAV" : mime.replace("audio/", "").toUpperCase(Locale.ROOT);
                text = name;
                if (f.containsKey("bits-per-sample")) text += " · " + f.getInteger("bits-per-sample") + " bits";
                else if (f.containsKey(MediaFormat.KEY_BIT_RATE)) text += " · " + f.getInteger(MediaFormat.KEY_BIT_RATE) / 1000 + " kbps";
                if (f.containsKey(MediaFormat.KEY_SAMPLE_RATE)) {
                    float k = f.getInteger(MediaFormat.KEY_SAMPLE_RATE) / 1000f;
                    text += " · " + (k == Math.rint(k) ? "" + (int) k : String.format(Locale.ROOT, "%.1f", k)) + " kHz";
                }
            } catch (Exception ignored) {
                // Sin datos de formato: se deja la línea vacía en vez de suponer.
            } finally {
                x.release();
            }
            String done = text;
            main.post(() -> { if (nowId == t.id) quality.setText(done); });
        });
    }

    private void showQueue() {
        queueAdapter.items = player == null ? new ArrayList<>() : player.items();
        queueAdapter.notifyDataSetChanged();
    }

    private void showLibrary() {
        boolean searching = search.getVisibility() == View.VISIBLE;
        boolean open = detail != null && !searching;
        if (detail != null) detail = refreshed(detail);
        libraryTitle.setText(open ? detail.title : "Mi música");
        ((FrameLayout.LayoutParams) libraryTitle.getLayoutParams()).leftMargin = Ui.px(open ? 68 : 32);
        ((FrameLayout.LayoutParams) libraryTitle.getLayoutParams()).width = Ui.px(open ? 218 : 250);
        libraryTitle.requestLayout();
        libraryTitle.setVisibility(searching ? View.GONE : View.VISIBLE);
        libraryBack.setVisibility(open ? View.VISIBLE : View.GONE);
        find.set(searching ? Widgets.CLOSE : Widgets.FIND, searching ? "Cerrar búsqueda" : "Buscar", Ui.LINE);
        tabs.setVisibility(open || searching ? View.GONE : View.VISIBLE);
        detailActions.setVisibility(open ? View.VISIBLE : View.GONE);
        for (int i = 0; i < 4; i++) {
            tabButtons[i].setSelected(i == tab);
            tabButtons[i].setTextColor(i == tab ? Ui.TEXT : Ui.MUTED);
            tabButtons[i].setTypeface(Ui.text(this, "", 14, i == tab ? 600 : 500, 0, 0).getTypeface());
        }
        albumAdapter.set(library.albums);
        boolean asGrid = !open && !searching && tab == 0;
        BaseAdapter wanted = open || searching || tab == 2 ? songAdapter : groupAdapter;
        if (wanted == songAdapter) songAdapter.set(open ? detail.tracks : searching ? matches() : library.songs);
        else groupAdapter.set(tab == 1 ? library.artists : library.folders);
        if (list.getAdapter() != wanted) list.setAdapter(wanted);
        boolean none = asGrid ? library.albums.isEmpty() : wanted.getCount() == 0;
        grid.setVisibility(asGrid && !none ? View.VISIBLE : View.GONE);
        list.setVisibility(!asGrid && !none ? View.VISIBLE : View.GONE);
        empty.setVisibility(none ? View.VISIBLE : View.GONE);
        emptyAction.setVisibility(none && !allowed() ? View.VISIBLE : View.GONE);
        empty.setText(!allowed() ? "Alondra necesita permiso para ver la música guardada en este teléfono."
                : !scanned ? "Buscando música…"
                : searching && !library.songs.isEmpty() ? "No hay canciones con ese nombre."
                : "Aún no hay música.\nCopia canciones a la carpeta Music del teléfono o a la microSD.");
    }

    private Library.Group refreshed(Library.Group g) {
        for (List<Library.Group> all : java.util.Arrays.asList(library.albums, library.artists, library.folders))
            for (Library.Group x : all) if (x == g) return g;
        List<Library.Group> now = tab == 1 ? library.artists : tab == 3 ? library.folders : library.albums;
        for (Library.Group x : now) if (x.title.equals(g.title) && x.tracks.get(0).albumId == g.tracks.get(0).albumId) return x;
        return g;
    }

    private static String plain(String s) {
        return Normalizer.normalize(s, Normalizer.Form.NFD).replaceAll("\\p{M}+", "").toLowerCase(Locale.ROOT);
    }

    private List<Track> matches() {
        String wanted = plain(filter.trim());
        if (wanted.isEmpty()) return library.songs;
        List<Track> out = new ArrayList<>();
        for (Track t : library.songs) if (plain(t.title + " " + t.artist + " " + t.album).contains(wanted)) out.add(t);
        return out;
    }

    private void showSystem() {
        Intent b = registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
        if (b != null) {
            int level = b.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) * 100 / Math.max(1, b.getIntExtra(BatteryManager.EXTRA_SCALE, 100));
            boolean plugged = b.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) != 0;
            batteryWord.setText(level + " % · " + (plugged ? "Conectada" : level < 15 ? "Muy baja" : level < 30 ? "Baja" : "Bien"));
            int color = level < 30 && !plugged ? Ui.ACCENT : Ui.LINE;
            batteryWord.setTextColor(color);
            batteryBar.set(level / 100f, color);
        }
        File card = null;
        for (File f : getExternalFilesDirs(null))
            if (f != null && Environment.isExternalStorageRemovable(f) && Environment.MEDIA_MOUNTED.equals(Environment.getExternalStorageState(f))) card = f;
        StatFs space = new StatFs((card == null ? Environment.getDataDirectory() : card).getPath());
        int used = (int) (100 - space.getAvailableBytes() * 100 / Math.max(1, space.getTotalBytes()));
        storageName.setText(card == null ? "Memoria interna" : "microSD");
        storageWord.setText(used + " % · " + (used >= 95 ? "Casi llena" : used >= 80 ? "Poco espacio" : "Con espacio"));
        storageWord.setTextColor(used >= 80 ? Ui.ACCENT : Ui.LINE);
        storageBar.set(used / 100f, used >= 80 ? Ui.ACCENT : Ui.LINE);
        spotifySub.setText(installed(SPOTIFY) ? "Abrir" : "Sin instalar");
        youtubeSub.setText(installed(YOUTUBE) ? "Abrir" : "Sin instalar");
        AudioManager am = getSystemService(AudioManager.class);
        volume.setMax(am.getStreamMaxVolume(AudioManager.STREAM_MUSIC));
        volume.setProgress(am.getStreamVolume(AudioManager.STREAM_MUSIC));
        showVolume();
        showOutput();
    }

    private void showVolume() {
        int v = volume.getProgress() * 100 / Math.max(1, volume.getMax());
        volumeWord.setText(v + " % · " + (v == 0 ? "Silencio" : v < 35 ? "Bajo" : v <= 75 ? "Normal" : "Alto"));
        volumeWord.setTextColor(v > 75 ? Ui.ACCENT : Ui.LINE);
    }

    private static int kind(int type) {
        switch (type) {
            case AudioDeviceInfo.TYPE_USB_DEVICE: case AudioDeviceInfo.TYPE_USB_HEADSET: case AudioDeviceInfo.TYPE_USB_ACCESSORY: return 0;
            case AudioDeviceInfo.TYPE_WIRED_HEADPHONES: case AudioDeviceInfo.TYPE_WIRED_HEADSET: case AudioDeviceInfo.TYPE_LINE_ANALOG: return 1;
            case AudioDeviceInfo.TYPE_BLUETOOTH_A2DP: return 2;
            case AudioDeviceInfo.TYPE_BUILTIN_SPEAKER: return 3;
            default: return -1;
        }
    }

    private void showOutput() {
        boolean[] present = new boolean[4];
        for (AudioDeviceInfo d : getSystemService(AudioManager.class).getDevices(AudioManager.GET_DEVICES_OUTPUTS))
            if (kind(d.getType()) >= 0) present[kind(d.getType())] = true;
        AudioDeviceInfo routed = player == null ? null : player.routedDevice();
        int real = routed == null ? -1 : kind(routed.getType());
        int now = real >= 0 ? real : present[2] ? 2 : present[0] ? 0 : present[1] ? 1 : 3;
        String[] names = {"DAC USB", "Conector de 3.5 mm", "Bluetooth", "Parlante del teléfono"};
        for (int i = 0; i < 4; i++) {
            outputWords[i].setText(i == now ? (real >= 0 ? "En uso" : "Lista") : present[i] ? "Conectada" : "Sin conectar");
            if (i == 3 && i != now) outputWords[i].setText("En espera");
            outputWords[i].setTextColor(i == now ? Ui.OK : Ui.MUTED);
        }
        status.setText("Listo · " + names[now]);
        route.setText((real >= 0 ? "Suena por: " : "Saldrá por: ") + names[now]);
    }

    // ---- Listas ----

    private final class Groups extends BaseAdapter {
        private final boolean covers;
        List<Library.Group> items = new ArrayList<>();
        Groups(boolean covers) { this.covers = covers; }
        void set(List<Library.Group> l) { if (items != l) { items = l; notifyDataSetChanged(); } }
        @Override public int getCount() { return items.size(); }
        @Override public Object getItem(int i) { return items.get(i); }
        @Override public long getItemId(int i) { return i; }
        @Override public View getView(int i, View old, ViewGroup parent) {
            Library.Group g = items.get(i);
            FrameLayout f = (FrameLayout) old;
            if (f == null) {
                f = new FrameLayout(MainActivity.this);
                if (covers) {
                    Ui.put(f, new Widgets.Cover(MainActivity.this, 116, 136, 6), 6, 0, 128, 148);
                    Ui.put(f, Ui.text(MainActivity.this, "", 14, 600, Ui.TEXT, Gravity.CENTER_HORIZONTAL), 0, 154, 140, 19);
                    Ui.put(f, Ui.text(MainActivity.this, "", 12, 400, Ui.MUTED, Gravity.CENTER_HORIZONTAL), 0, 174, 140, 17);
                    f.setLayoutParams(new GridView.LayoutParams(Ui.px(140), Ui.px(194)));
                } else {
                    Ui.put(f, new Widgets.Cover(MainActivity.this, 38, 46, 4), 6, 5, 46, 54);
                    Ui.put(f, Ui.text(MainActivity.this, "", 15, 600, Ui.TEXT, Gravity.START), 66, 12, 232, 20);
                    Ui.put(f, Ui.text(MainActivity.this, "", 12, 400, Ui.MUTED, Gravity.START), 66, 34, 232, 17);
                    f.setLayoutParams(new ListView.LayoutParams(-1, Ui.px(64)));
                }
            }
            ((Widgets.Cover) f.getChildAt(0)).show(g.tracks.get(0));
            ((TextView) f.getChildAt(1)).setText(g.title);
            ((TextView) f.getChildAt(2)).setText(g.subtitle);
            return f;
        }
    }

    private final class Songs extends BaseAdapter {
        List<Track> items = new ArrayList<>();
        void set(List<Track> l) { items = l; notifyDataSetChanged(); }
        @Override public int getCount() { return items.size(); }
        @Override public Object getItem(int i) { return items.get(i); }
        @Override public long getItemId(int i) { return items.get(i).id; }
        @Override public View getView(int i, View old, ViewGroup parent) {
            Track t = items.get(i);
            FrameLayout f = (FrameLayout) old;
            if (f == null) {
                f = new FrameLayout(MainActivity.this);
                Ui.put(f, Ui.text(MainActivity.this, "", 15, 600, Ui.TEXT, Gravity.START), 8, 9, 232, 20);
                Ui.put(f, Ui.text(MainActivity.this, "", 12, 400, Ui.MUTED, Gravity.START), 8, 31, 232, 17);
                Ui.put(f, Ui.text(MainActivity.this, "", 13, 500, Ui.MUTED, Gravity.END), 244, 18, 56, 20);
                f.setLayoutParams(new ListView.LayoutParams(-1, Ui.px(56)));
            }
            Track now = player == null ? null : player.current();
            boolean current = now != null && (this == queueAdapter ? i == player.index() : now.id == t.id);
            TextView title = (TextView) f.getChildAt(0);
            title.setText(t.title);
            title.setTextColor(current ? Ui.ACCENT : Ui.TEXT);
            ((TextView) f.getChildAt(1)).setText(current ? "Suena ahora · " + t.artist : t.artist);
            ((TextView) f.getChildAt(2)).setText(Track.time(t.duration));
            return f;
        }
    }
}
