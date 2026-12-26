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
    private static final int HOME = 0, LIBRARY = 1, SOUND = 2, NOW = 3, QUEUE = 4, RADIO = 5, LINK = 6, TONE = 7, SURPRISE = 8, FIXES = 9;
    private static final String MUSIC = android.os.Build.VERSION.SDK_INT >= 33 ? Manifest.permission.READ_MEDIA_AUDIO : Manifest.permission.READ_EXTERNAL_STORAGE;

    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final FrameLayout[] pages = new FrameLayout[10];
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
    private Widgets.Icon heart;
    // Radio
    private static final int EXPLORE = 0, ANDEAN = 1, FAVORITES = 2;
    private static final int NOTHING = 0, GENRE = 1, COUNTRY = 2, ZONE = 3;
    private Radio radio;
    private int radioTab, radioAsk, picking = NOTHING;
    private boolean radioLoaded;
    private final Button[] radioTabs = new Button[3];
    private Button byGenre, byPlace, byZone;
    private ListView radioList;
    private TextView radioTitle, radioEmpty;
    private Button radioRetry;
    private EditText radioSearch;
    private Widgets.Icon radioFind;
    private final Songs stationAdapter = new Songs();
    private final Choices choiceAdapter = new Choices();
    private final Runnable radioLookup = this::loadRadio;
    // «Sorpréndeme»
    private static final String[] WAYS = {"Cerca", "Un paso al costado", "Lo opuesto"};
    private final FrameLayout[] ways = new FrameLayout[3];
    private final TextView[] wayWords = new TextView[3];
    private Button startButton, clearHistory, another, mismatch, openFixes, shareFixes;
    private TextView startWord, surpriseWord, historyWord, whyWord;
    private ListView startList, fixList;
    private TextView fixEmpty;
    private final FixRows fixAdapter = new FixRows();
    private final Choices startAdapter = new Choices();
    private int surpriseAsk, lastWay = Compass.NEAR;
    private boolean surprising;
    // Spotify y otras apps
    private Remote remote;
    private String linked = Remote.SPOTIFY;
    private Widgets.Backdrop linkVitral;
    private Object linkCover;
    private TextView linkTitle, linkArtist, linkElapsed, linkTotal, linkMessage;
    private Widgets.Whip linkWhip;
    private Widgets.Pill linkPlay;
    private Widgets.Icon linkPrevious, linkNext;
    private Button linkAction;
    private boolean linkDragging;
    // Sonido
    private final TextView[] outputWords = new TextView[4];
    private Widgets.Volume volume;
    private TextView volumeWord;
    // Ecualizador
    private Button toneOpen, toneSwitch;
    private final Button[] presets = new Button[Tuning.NAMES.length];
    private FrameLayout bands;
    private Widgets.Curve curve;
    private Widgets.Fader[] faders = {};
    private TextView[] bandWords = {};
    private TextView toneWord, bassWord, toneNote;
    private Widgets.Volume bass;
    private boolean showingTone;
    private ListView queueList;

    private final Runnable tick = new Runnable() {
        @Override public void run() {
            showPosition();
            if (page == LINK) showLinkPosition();
            if (player != null && player.isPlaying() || page == LINK && remote.playing()) main.postDelayed(this, 500);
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
        Language.init(this);
        radio = new Radio(this);
        remote = new Remote(this, this::showLink);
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
        buildRadio(pages[RADIO]);
        buildLink(pages[LINK]);
        buildTone(pages[TONE]);
        buildSurprise(pages[SURPRISE]);
        buildFixes(pages[FIXES]);
        setContentView(root);
        if (!allowed()) requestPermissions(android.os.Build.VERSION.SDK_INT >= 33
                ? new String[]{MUSIC, Manifest.permission.POST_NOTIFICATIONS} : new String[]{MUSIC}, 1);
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
        remote.start();
        showSystem();
        showLink();
    }

    @Override protected void onStop() {
        super.onStop();
        main.removeCallbacks(tick);
        main.removeCallbacks(rescan);
        remote.stop();
        unregisterReceiver(system);
        getSystemService(AudioManager.class).unregisterAudioDeviceCallback(devices);
        getContentResolver().unregisterContentObserver(changes);
        if (player != null) player.setListener(null);
        if (bound) unbindService(connection);
        bound = false;
        player = null;
    }

    @Override protected void onDestroy() { main.removeCallbacks(radioLookup); worker.shutdown(); radio.close(); super.onDestroy(); }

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
        else if (page == RADIO && radioSearch.getVisibility() == View.VISIBLE) closeRadioSearch();
        else if (page == RADIO && picking != NOTHING) pick(NOTHING);
        else if (page == QUEUE) go(NOW);
        else if (page == TONE) go(SOUND);
        else if (page == SURPRISE && startList.getVisibility() == View.VISIBLE) pickStart(false);
        else if (page == SURPRISE) go(RADIO);
        else if (page == FIXES) go(SURPRISE);
        else if (page == NOW) go(before);
        else if (page != HOME) go(HOME);
        else moveTaskToBack(true);
    }

    private final android.media.AudioDeviceCallback devices = new android.media.AudioDeviceCallback() {
        @Override public void onAudioDevicesAdded(AudioDeviceInfo[] d) { showSystem(); }
        @Override public void onAudioDevicesRemoved(AudioDeviceInfo[] d) { showSystem(); }
    };

    private boolean allowed() { return checkSelfPermission(MUSIC) == PackageManager.PERMISSION_GRANTED; }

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
        if (next == RADIO && (!radioLoaded || radioTab == FAVORITES)) loadRadio();
        if (next == LINK) showLink();
        if (next == TONE) openTone();
        if (next == SURPRISE) openSurprise();
        if (next == FIXES) showFixes();
        showPosition();
    }

    // ---- Construcción de pantallas ----

    private void nav(FrameLayout p, int on) {
        String[] names = {L.t("Inicio"), L.t("Biblioteca"), L.t("Sonido")}, icons = {Widgets.HOME, Widgets.LIBRARY, Widgets.SOUND};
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

    private void pickLanguage() {
        String[] shown = new String[L.ALL.length + 1];
        String chosen = Language.chosen(this);
        int now = 0;
        shown[0] = L.t("Automático");
        for (int i = 0; i < L.ALL.length; i++) {
            shown[i + 1] = L.ALL[i][0].toUpperCase(Locale.ROOT) + "   " + L.ALL[i][1];
            if (L.ALL[i][0].equals(chosen)) now = i + 1;
        }
        new android.app.AlertDialog.Builder(this).setTitle(L.t("Idioma"))
                .setSingleChoiceItems(shown, now, (d, i) -> { d.dismiss(); Language.choose(this, i == 0 ? "" : L.ALL[i - 1][0]); recreate(); })
                .setNegativeButton(L.t("Cancelar"), null).show();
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
        homeCover.setContentDescription(L.t("Abrir lo que suena"));
        homeCover.setOnClickListener(v -> openNow());
        homeHint = Ui.put(p, Ui.text(this, "", 12, 400, Ui.MUTED, Gravity.START), 128, 246, 122, 16);
        homeTitle = Ui.put(p, sliding(Ui.text(this, "", 17, 600, Ui.TEXT, Gravity.START)), 128, 264, 122, 23);
        homeSub = Ui.put(p, Ui.text(this, "", 13, 400, Ui.MUTED, Gravity.START), 128, 288, 122, 18);
        homePlay = Ui.put(p, new Widgets.Pill(this, 68, 48, 22), 256, 251, 68, 52);
        homePlay.setOnClickListener(v -> playSomething());
        View rule = new View(this);
        rule.setBackgroundColor(Ui.COPPER);
        Ui.put(p, rule, 179.5f, 358, 1, 112);
        sub(source(p, L.t("Mi música"), 36, 350, v -> { tabTo(0); go(LIBRARY); }), L.t("En el teléfono"));
        spotifySub = sub(source(p, "Spotify", 186, 350, v -> openLink(Remote.SPOTIFY)), "");
        youtubeSub = sub(source(p, "YouTube Music", 36, 420, v -> openLink(Remote.YOUTUBE)), "");
        sub(source(p, L.t("Radio"), 186, 420, v -> go(RADIO)), L.t("Emisoras en vivo"));
        Ui.put(p, Ui.text(this, L.t("Batería"), 13, 600, Ui.TEXT, Gravity.START), 48, 512, 110, 17);
        batteryWord = Ui.put(p, Ui.text(this, "", 13, 600, Ui.LINE, Gravity.END), 158, 512, 160, 17);
        batteryBar = Ui.put(p, new Widgets.Bar(this), 47, 533, 272, 14);
        storageName = Ui.put(p, Ui.text(this, "", 13, 600, Ui.TEXT, Gravity.START), 48, 562, 130, 17);
        storageWord = Ui.put(p, Ui.text(this, "", 13, 600, Ui.LINE, Gravity.END), 168, 562, 150, 17);
        storageBar = Ui.put(p, new Widgets.Bar(this), 47, 583, 272, 14);
        Button speak = Ui.put(p, Widgets.outline(this, L.code().toUpperCase(Locale.ROOT) + " · " + L.name(L.code()), false), 110, 608, 140, 44);
        speak.setContentDescription(L.t("Idioma") + ": " + L.name(L.code()));
        speak.setOnClickListener(v -> pickLanguage());
        nav(p, HOME);
    }

    private void buildLibrary(FrameLayout p) {
        Ui.put(p, new Widgets.Backdrop(this, Widgets.Backdrop.OCTAGON), 0, 0, 360, 760);
        libraryBack = Ui.put(p, new Widgets.Icon(this, Widgets.BACK, L.t("Volver"), Ui.LINE, 24, false), 18, 30, 48, 48);
        libraryBack.setOnClickListener(v -> openGroup(null));
        libraryTitle = Ui.put(p, Ui.text(this, "", 26, 600, Ui.LINE, Gravity.START), 32, 36, 250, 36);
        search = searchField(L.t("Canción, artista o álbum"), () -> { filter = search.getText().toString(); showLibrary(); });
        Ui.put(p, search, 28, 28, 256, 52);
        find = Ui.put(p, new Widgets.Icon(this, Widgets.FIND, L.t("Buscar"), Ui.LINE, 24, false), 290, 30, 48, 48);
        find.setOnClickListener(v -> { if (search.getVisibility() == View.VISIBLE) closeSearch(); else openSearch(); });
        tabs = Ui.put(p, new FrameLayout(this), 28, 82, 304, 46);
        String[] names = {L.t("Álbumes"), L.t("Artistas"), L.t("Canciones"), L.t("Carpetas")};
        for (int i = 0; i < 4; i++) {
            int target = i;
            tabButtons[i] = Ui.put(tabs, tab(names[i], v -> tabTo(target)), 76 * i, 0, 76, 44);
        }
        detailActions = Ui.put(p, new FrameLayout(this), 32, 84, 296, 46);
        Button all = Ui.put(detailActions, Widgets.outline(this, L.t("Reproducir todo"), true), 0, 0, 143, 44);
        all.setOnClickListener(v -> { if (player != null && detail != null) { player.playList(detail.tracks, 0); openNow(); } });
        Button mix = Ui.put(detailActions, Widgets.outline(this, L.t("Aleatorio"), false), 153, 0, 143, 44);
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
        emptyAction = Ui.put(p, Widgets.outline(this, L.t("Permitir acceso a la música"), true), 60, 366, 240, 46);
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
        miniPlay = Ui.put(mini, new Widgets.Icon(this, Widgets.PLAY, L.t("Reproducir"), Ui.ACCENT, 26, true), 254, 11, 48, 48);
        miniPlay.setOnClickListener(v -> { if (player != null) player.toggle(); });
        nav(p, LIBRARY);
        tabTo(0);
    }

    private EditText searchField(String hint, Runnable changed) {
        EditText e = new EditText(this);
        e.setTextSize(android.util.TypedValue.COMPLEX_UNIT_PX, Ui.px(17));
        e.setTypeface(Ui.text(this, "", 17, 600, 0, 0).getTypeface());
        e.setTextColor(Ui.TEXT);
        e.setHintTextColor(Ui.MUTED);
        e.setHint(hint);
        e.setSingleLine(true);
        e.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        e.setImeOptions(EditorInfo.IME_ACTION_SEARCH | EditorInfo.IME_FLAG_NO_EXTRACT_UI);
        e.setOnEditorActionListener((v, a, k) -> { hideKeyboard(); return true; });
        e.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int a, int b, int c) { }
            @Override public void onTextChanged(CharSequence s, int a, int b, int c) { }
            @Override public void afterTextChanged(Editable s) { changed.run(); }
        });
        e.setVisibility(View.GONE);
        return e;
    }

    private Button tab(String name, View.OnClickListener click) {
        Button b = new Button(this) {
            @Override protected void onDraw(android.graphics.Canvas c) {
                super.onDraw(c);
                c.translate(getScrollX(), getScrollY()); // El texto de una sola línea se dibuja desplazado.
                if (isSelected()) c.drawRect(Ui.px(4), getHeight() - Ui.px(2), getWidth() - Ui.px(4), getHeight(), Curves.fill(Ui.ACCENT));
            }
        };
        b.setText(name);
        b.setAllCaps(false);
        b.setSingleLine(true);
        b.setEllipsize(android.text.TextUtils.TruncateAt.END);
        b.setTextSize(android.util.TypedValue.COMPLEX_UNIT_PX, 14 * Ui.scale);
        b.setPadding(0, 0, 0, 0);
        b.setMinWidth(0);
        b.setMinimumWidth(0);
        b.setBackground(Ui.touch(8));
        b.setStateListAnimator(null);
        b.setOnClickListener(click);
        return b;
    }

    private void mark(Button b, boolean on) {
        b.setSelected(on);
        b.setTextColor(on ? Ui.TEXT : Ui.MUTED);
        b.setTypeface(Ui.text(this, "", 14, on ? 600 : 500, 0, 0).getTypeface());
    }

    /** Los títulos largos se deslizan dos veces y se detienen. */
    private static TextView sliding(TextView t) {
        t.setEllipsize(android.text.TextUtils.TruncateAt.MARQUEE);
        t.setMarqueeRepeatLimit(2);
        t.setHorizontalFadingEdgeEnabled(true);
        t.setSelected(true);
        return t;
    }

    /** Volver a poner el mismo texto reiniciaría el deslizamiento. */
    private static void put(TextView t, String s) { if (!s.contentEquals(t.getText())) t.setText(s); }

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
        Ui.put(p, new Widgets.Icon(this, Widgets.BACK, L.t("Volver"), Ui.LINE, 24, false), 6, 6, 48, 48).setOnClickListener(v -> onBackPressed());
        Ui.put(p, new Widgets.Icon(this, Widgets.LIST, L.t("Ver la cola"), Ui.LINE, 24, false), 306, 6, 48, 48).setOnClickListener(v -> go(QUEUE));
        nowTitle = Ui.put(p, Ui.text(this, "", 25, 600, Ui.TEXT, Gravity.CENTER_HORIZONTAL), 32, 426, 296, 34);
        nowArtist = Ui.put(p, Ui.text(this, "", 15, 400, Ui.MUTED, Gravity.CENTER_HORIZONTAL), 32, 460, 296, 21);
        sliding(nowTitle);
        sliding(nowArtist);
        whip = Ui.put(p, new Widgets.Whip(this), 32, 488, 296, 48);
        whip.setContentDescription(L.t("Avance de la canción"));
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
        shuffle.setOnClickListener(v -> { if (player != null) { player.toggleShuffle(); say(player.shuffle() ? L.t("Aleatorio activado") : L.t("Aleatorio desactivado")); } });
        Ui.put(p, new Widgets.Icon(this, Widgets.PREVIOUS, L.t("Anterior"), Ui.LINE, 28, true), 76, 580, 48, 48).setOnClickListener(v -> { if (player != null) player.previous(); });
        nowPlay = Ui.put(p, new Widgets.Pill(this, 104, 64, 30), 128, 572, 104, 68);
        nowPlay.setOnClickListener(v -> { if (player != null) player.toggle(); });
        Ui.put(p, new Widgets.Icon(this, Widgets.NEXT, L.t("Siguiente"), Ui.LINE, 28, true), 236, 580, 48, 48).setOnClickListener(v -> { if (player != null) player.next(); });
        repeat = Ui.put(p, new Widgets.Icon(this, Widgets.REPEAT, "", Ui.MUTED, 24, false), 288, 580, 48, 48);
        repeat.setOnClickListener(v -> {
            if (player == null) return;
            player.cycleRepeat();
            say(player.repeat() == PlayQueue.REPEAT_ALL ? L.t("Repetir todo") : player.repeat() == PlayQueue.REPEAT_ONE ? L.t("Repetir esta canción") : L.t("Sin repetir"));
        });
        heart = Ui.put(p, new Widgets.Icon(this, Widgets.HEART, "", Ui.MUTED, 24, false), 288, 580, 48, 48);
        heart.setOnClickListener(v -> {
            if (player == null || !player.live()) return;
            say(radio.toggleFavorite(player.current()) ? L.t("Guardada en Favoritas") : L.t("Quitada de Favoritas"));
            showHeart(player.current());
        });
        whyWord = Ui.text(this, "", 12.5f, 400, Ui.TEXT, Gravity.CENTER_HORIZONTAL);
        whyWord.setSingleLine(false);
        whyWord.setMaxLines(5);
        whyWord.setAutoSizeTextTypeUniformWithConfiguration(Math.round(10.5f * Ui.scale), Math.round(12.5f * Ui.scale), 1, android.util.TypedValue.COMPLEX_UNIT_PX);
        Ui.put(p, whyWord, 28, 484, 304, 64);
        another = Ui.put(p, Widgets.outline(this, L.t("Otra sorpresa"), true), 186, 660, 132, 44);
        another.setOnClickListener(v -> surprise(lastWay));
        mismatch = Ui.put(p, Widgets.outline(this, L.t("No coincide"), false), 50, 660, 128, 44);
        mismatch.setOnClickListener(v -> {
            if (player == null || player.current() == null || player.current().aim.isEmpty()) return;
            radio.journal().reject(player.current());
            say(L.t("Anotado. No volverá a salir por sorpresa."));
            surprise(lastWay);
        });
        quality = Ui.put(p, Ui.text(this, "", 13, 400, Ui.MUTED, Gravity.CENTER_HORIZONTAL), 60, 662, 240, 20);
        route = Ui.put(p, Ui.text(this, "", 13, 400, Ui.MUTED, Gravity.CENTER_HORIZONTAL), 60, 682, 240, 20);
    }

    private void buildQueue(FrameLayout p) {
        Ui.put(p, new Widgets.Backdrop(this, Widgets.Backdrop.OCTAGON), 0, 0, 360, 760);
        Ui.put(p, new Widgets.Icon(this, Widgets.BACK, L.t("Volver"), Ui.LINE, 24, false), 18, 30, 48, 48).setOnClickListener(v -> go(NOW));
        Ui.put(p, Ui.text(this, L.t("En cola"), 26, 600, Ui.LINE, Gravity.START), 68, 36, 260, 36);
        queueList = Ui.put(p, plainList(), 26, 92, 308, 636);
        queueList.setAdapter(queueAdapter);
        queueList.setOnItemClickListener((a, v, i, id) -> { if (player != null) player.jump(i); });
    }

    private void buildRadio(FrameLayout p) {
        Ui.put(p, new Widgets.Backdrop(this, Widgets.Backdrop.OCTAGON), 0, 0, 360, 760);
        Ui.put(p, new Widgets.Icon(this, Widgets.BACK, L.t("Volver"), Ui.LINE, 24, false), 18, 30, 48, 48).setOnClickListener(v -> onBackPressed());
        radioTitle = Ui.put(p, Ui.text(this, L.t("Radio"), 26, 600, Ui.LINE, Gravity.START), 68, 36, 210, 36);
        radioSearch = searchField(L.t("Nombre, género o lugar"), () -> { main.removeCallbacks(radioLookup); main.postDelayed(radioLookup, 600); });
        Ui.put(p, radioSearch, 64, 28, 222, 52);
        radioFind = Ui.put(p, new Widgets.Icon(this, Widgets.FIND, L.t("Buscar emisora"), Ui.LINE, 24, false), 290, 30, 48, 48);
        radioFind.setOnClickListener(v -> {
            if (radioSearch.getVisibility() == View.VISIBLE) { closeRadioSearch(); return; }
            picking = NOTHING;
            radioSearch.setVisibility(View.VISIBLE);
            radioTitle.setVisibility(View.GONE);
            radioFind.set(Widgets.CLOSE, L.t("Cerrar búsqueda"), Ui.LINE);
            radioSearch.requestFocus();
            getSystemService(InputMethodManager.class).showSoftInput(radioSearch, InputMethodManager.SHOW_IMPLICIT);
        });
        String[] names = {L.t("Explorar"), L.t("Andina"), L.t("Favoritas")};
        for (int i = 0; i < 3; i++) {
            int target = i;
            radioTabs[i] = Ui.put(p, tab(names[i], v -> radioTo(target)), 28 + 101.3f * i, 82, 101, 44);
        }
        byGenre = Ui.put(p, Widgets.outline(this, "", false), 32, 136, 143, 44);
        byGenre.setOnClickListener(v -> pick(GENRE));
        byPlace = Ui.put(p, Widgets.outline(this, "", false), 185, 136, 143, 44);
        byPlace.setOnClickListener(v -> pick(COUNTRY));
        byZone = Ui.put(p, Widgets.outline(this, "", false), 32, 136, 296, 44);
        byZone.setOnClickListener(v -> pick(ZONE));
        for (Button b : new Button[]{byGenre, byPlace, byZone}) { b.setMaxLines(1); b.setEllipsize(android.text.TextUtils.TruncateAt.END); }
        radioList = Ui.put(p, plainList(), 26, 138, 308, 520);
        radioList.setOnItemClickListener((a, v, i, id) -> {
            hideKeyboard();
            if (radioList.getAdapter() != choiceAdapter) { if (player != null) { player.playList(stationAdapter.items, i); openNow(); } return; }
            String key = choiceAdapter.items.get(i).key;
            if (picking == GENRE) radio.setGenre(key); else if (picking == COUNTRY) radio.setCountry(key); else radio.setZone(key);
            pick(NOTHING);
        });
        radioEmpty = Ui.text(this, "", 15, 400, Ui.MUTED, Gravity.CENTER_HORIZONTAL);
        radioEmpty.setSingleLine(false);
        radioEmpty.setLineSpacing(0, 1.25f);
        Ui.put(p, radioEmpty, 48, 230, 264, 110);
        radioRetry = Ui.put(p, Widgets.outline(this, L.t("Intentar de nuevo"), true), 80, 352, 200, 46);
        radioRetry.setOnClickListener(v -> loadRadio());
        Ui.put(p, Widgets.outline(this, L.t("Sorpréndeme"), true), 32, 672, 152, 46).setOnClickListener(v -> go(SURPRISE));
        Ui.put(p, Widgets.outline(this, "Radio Garden", false), 192, 672, 136, 46).setOnClickListener(v -> openGarden());
    }

    private void buildSurprise(FrameLayout p) {
        Ui.put(p, new Widgets.Backdrop(this, Widgets.Backdrop.OCTAGON), 0, 0, 360, 760);
        Ui.put(p, new Widgets.Icon(this, Widgets.BACK, L.t("Volver"), Ui.LINE, 24, false), 18, 30, 48, 48).setOnClickListener(v -> onBackPressed());
        Ui.put(p, Ui.text(this, L.t("Sorpréndeme"), 26, 600, Ui.LINE, Gravity.START), 68, 36, 260, 36);
        startWord = Ui.put(p, Ui.text(this, "", 13, 400, Ui.MUTED, Gravity.START), 32, 92, 296, 18);
        startButton = Ui.put(p, Widgets.outline(this, "", false), 32, 116, 296, 44);
        startButton.setOnClickListener(v -> pickStart(startList.getVisibility() != View.VISIBLE));
        for (int i = 0; i < 3; i++) {
            int way = i;
            FrameLayout f = ways[i] = new FrameLayout(this);
            android.graphics.drawable.GradientDrawable edge = new android.graphics.drawable.GradientDrawable();
            edge.setCornerRadius(20 * Ui.scale);
            edge.setStroke(Ui.px(1.4f), Ui.SOFT);
            f.setBackground(edge);
            f.setForeground(Ui.touch(20));
            f.setOnClickListener(v -> surprise(way));
            Ui.put(f, Ui.text(this, L.t(WAYS[i]), 18, 600, Ui.LINE, Gravity.START), 20, 14, 256, 24);
            wayWords[i] = Ui.text(this, "", 13, 400, Ui.MUTED, Gravity.START);
            wayWords[i].setSingleLine(false);
            wayWords[i].setMaxLines(2);
            wayWords[i].setGravity(Gravity.START | Gravity.TOP);
            Ui.put(f, wayWords[i], 20, 42, 256, 38);
            Ui.put(p, f, 32, 184 + 106 * i, 296, 94);
        }
        surpriseWord = Ui.text(this, "", 14, 600, Ui.LINE, Gravity.CENTER_HORIZONTAL);
        surpriseWord.setSingleLine(false);
        Ui.put(p, surpriseWord, 32, 506, 296, 44);
        historyWord = Ui.text(this, "", 13, 400, Ui.MUTED, Gravity.CENTER_HORIZONTAL);
        historyWord.setSingleLine(false);
        historyWord.setLineSpacing(0, 1.2f);
        Ui.put(p, historyWord, 40, 590, 280, 60);
        clearHistory = Ui.put(p, Widgets.outline(this, L.t("Borrar historial"), false), 32, 664, 144, 44);
        clearHistory.setOnClickListener(v -> new android.app.AlertDialog.Builder(this).setMessage(L.t("¿Borrar el historial de radio? Tus favoritas y tus correcciones se quedan."))
                .setNegativeButton(L.t("Cancelar"), null).setPositiveButton(L.t("Borrar"), (d, w) -> { radio.journal().clear(); showSurprise(); }).show());
        openFixes = Ui.put(p, Widgets.outline(this, "", false), 184, 664, 144, 44);
        openFixes.setOnClickListener(v -> go(FIXES));
        startList = Ui.put(p, plainList(), 26, 172, 308, 548);
        startList.setAdapter(startAdapter);
        startList.setOnItemClickListener((a, v, i, id) -> { radio.chooseStart(startAdapter.items.get(i).key); pickStart(false); });
        startList.setVisibility(View.GONE);
    }

    private void buildLink(FrameLayout p) {
        linkVitral = Ui.put(p, new Widgets.Backdrop(this, Widgets.Backdrop.VITRAL), 0, 0, 360, 760);
        Ui.put(p, new Widgets.Icon(this, Widgets.BACK, L.t("Volver"), Ui.LINE, 24, false), 6, 6, 48, 48).setOnClickListener(v -> onBackPressed());
        linkTitle = Ui.put(p, sliding(Ui.text(this, "", 25, 600, Ui.TEXT, Gravity.CENTER_HORIZONTAL)), 32, 426, 296, 34);
        linkArtist = Ui.put(p, sliding(Ui.text(this, "", 15, 400, Ui.MUTED, Gravity.CENTER_HORIZONTAL)), 32, 460, 296, 21);
        linkMessage = Ui.text(this, "", 15, 400, Ui.MUTED, Gravity.CENTER_HORIZONTAL);
        linkMessage.setSingleLine(false);
        linkMessage.setLineSpacing(0, 1.25f);
        Ui.put(p, linkMessage, 44, 470, 272, 140);
        linkWhip = Ui.put(p, new Widgets.Whip(this), 32, 488, 296, 48);
        linkWhip.setContentDescription(L.t("Avance de la canción"));
        linkWhip.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override public void onProgressChanged(SeekBar s, int v, boolean user) {
                if (user) linkElapsed.setText(Track.time(remote.duration() * v / s.getMax()));
                if (user && !linkDragging) remote.seekTo(remote.duration() * v / s.getMax());
            }
            @Override public void onStartTrackingTouch(SeekBar s) { linkDragging = true; }
            @Override public void onStopTrackingTouch(SeekBar s) { linkDragging = false; remote.seekTo(remote.duration() * s.getProgress() / s.getMax()); }
        });
        linkElapsed = Ui.put(p, Ui.text(this, "", 13, 600, Ui.MUTED, Gravity.START), 32, 540, 100, 18);
        linkTotal = Ui.put(p, Ui.text(this, "", 13, 600, Ui.MUTED, Gravity.END), 228, 540, 100, 18);
        linkElapsed.setFontFeatureSettings("tnum");
        linkTotal.setFontFeatureSettings("tnum");
        linkPrevious = Ui.put(p, new Widgets.Icon(this, Widgets.PREVIOUS, L.t("Anterior"), Ui.LINE, 28, true), 76, 580, 48, 48);
        linkPrevious.setOnClickListener(v -> remote.previous());
        linkPlay = Ui.put(p, new Widgets.Pill(this, 104, 64, 30), 128, 572, 104, 68);
        linkPlay.setOnClickListener(v -> remote.toggle());
        linkNext = Ui.put(p, new Widgets.Icon(this, Widgets.NEXT, L.t("Siguiente"), Ui.LINE, 28, true), 236, 580, 48, 48);
        linkNext.setOnClickListener(v -> remote.next());
        linkAction = Ui.put(p, Widgets.outline(this, "", true), 60, 666, 240, 46);
        linkAction.setOnClickListener(v -> {
            if (!installed(linked)) openStore(linked);
            else if (!remote.allowed()) startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS));
            else openApp(linked, Remote.label(linked));
        });
    }

    private void buildSound(FrameLayout p) {
        Ui.put(p, new Widgets.Backdrop(this, Widgets.Backdrop.OCTAGON), 0, 0, 360, 760);
        Ui.put(p, Ui.text(this, L.t("Sonido"), 26, 600, Ui.LINE, Gravity.START), 32, 36, 296, 36);
        Ui.put(p, Ui.text(this, L.t("Salida"), 13, 400, Ui.MUTED, Gravity.START), 32, 88, 200, 18);
        String[][] rows = {{L.t("DAC USB"), L.t("Por el puerto Micro-USB")}, {L.t("Audífonos o parlante"), L.t("Conector de 3.5 mm")},
                {"Bluetooth", L.t("Audífonos o parlante inalámbrico")}, {L.t("Parlante del teléfono"), L.t("Cuando no hay nada conectado")}};
        for (int i = 0; i < 4; i++) {
            float y = 112 + 60 * i;
            Ui.put(p, Ui.text(this, rows[i][0], 15, 600, Ui.TEXT, Gravity.START), 32, y + 8, 200, 21);
            Ui.put(p, Ui.text(this, rows[i][1], 12, 400, Ui.MUTED, Gravity.START), 32, y + 30, 210, 17);
            outputWords[i] = Ui.put(p, Ui.text(this, "", 13, 600, Ui.MUTED, Gravity.END), 218, y + 16, 110, 20);
            View rule = new View(this);
            rule.setBackgroundColor(Ui.TRACK);
            Ui.put(p, rule, 32, y + 59, 296, 1);
        }
        Button bt = Ui.put(p, Widgets.outline(this, L.t("Conectar por Bluetooth"), true), 32, 372, 296, 46);
        bt.setOnClickListener(v -> openBluetooth());
        Ui.put(p, Ui.text(this, L.t("Volumen"), 13, 600, Ui.TEXT, Gravity.START), 32, 452, 120, 18);
        volumeWord = Ui.put(p, Ui.text(this, "", 13, 600, Ui.LINE, Gravity.END), 158, 452, 170, 18);
        volume = Ui.put(p, new Widgets.Volume(this), 24, 472, 312, 48);
        volume.setContentDescription(L.t("Volumen de la música"));
        volume.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override public void onProgressChanged(SeekBar s, int v, boolean user) {
                if (user) getSystemService(AudioManager.class).setStreamVolume(AudioManager.STREAM_MUSIC, v, 0);
                showVolume();
            }
            @Override public void onStartTrackingTouch(SeekBar s) { }
            @Override public void onStopTrackingTouch(SeekBar s) { }
        });
        toneOpen = Ui.put(p, Widgets.outline(this, L.t("Ecualizador"), false), 32, 548, 296, 46);
        toneOpen.setOnClickListener(v -> go(TONE));
        nav(p, SOUND);
    }

    private void buildTone(FrameLayout p) {
        Ui.put(p, new Widgets.Backdrop(this, Widgets.Backdrop.OCTAGON), 0, 0, 360, 760);
        Ui.put(p, new Widgets.Icon(this, Widgets.BACK, L.t("Volver"), Ui.LINE, 24, false), 18, 30, 48, 48).setOnClickListener(v -> onBackPressed());
        TextView title = Ui.put(p, Ui.text(this, L.t("Ecualizador"), 24, 600, Ui.LINE, Gravity.START), 66, 36, 152, 36);
        title.setSingleLine(false); // En una sola línea fija, Android no ajusta el tamaño.
        title.setMaxLines(1);
        title.setEllipsize(null);
        title.setAutoSizeTextTypeUniformWithConfiguration(Math.round(16 * Ui.scale), Math.round(24 * Ui.scale), 1, android.util.TypedValue.COMPLEX_UNIT_PX);
        toneSwitch = Ui.put(p, Widgets.outline(this, "", false), 224, 32, 104, 44);
        toneSwitch.setOnClickListener(v -> { if (player != null) { player.tone().turn(!player.tone().on()); showTone(); } });
        for (int i = 0; i < presets.length; i++) {
            String name = Tuning.NAMES[i];
            presets[i] = Ui.put(p, Widgets.outline(this, L.t(name), false), 32 + 101 * (i % 3), 94 + 52 * (i / 3), 94, 44);
            presets[i].setOnClickListener(v -> { if (player != null) { player.tone().choose(name); showTone(); } });
        }
        bands = Ui.put(p, new FrameLayout(this), 24, 208, 312, 268);
        toneWord = Ui.put(p, Ui.text(this, "", 14, 600, Ui.LINE, Gravity.CENTER_HORIZONTAL), 32, 486, 296, 20);
        Ui.put(p, Ui.text(this, L.t("Refuerzo de graves"), 13, 600, Ui.TEXT, Gravity.START), 32, 532, 160, 18);
        bassWord = Ui.put(p, Ui.text(this, "", 13, 600, Ui.LINE, Gravity.END), 192, 532, 136, 18);
        bass = Ui.put(p, new Widgets.Volume(this), 24, 552, 312, 48);
        bass.setMax(20);
        bass.setContentDescription(L.t("Refuerzo de graves"));
        bass.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override public void onProgressChanged(SeekBar s, int v, boolean user) { if (user && player != null) { player.tone().bass(v * 5); showTone(); } }
            @Override public void onStartTrackingTouch(SeekBar s) { }
            @Override public void onStopTrackingTouch(SeekBar s) { }
        });
        toneNote = Ui.text(this, "", 13, 400, Ui.MUTED, Gravity.CENTER_HORIZONTAL);
        toneNote.setSingleLine(false);
        toneNote.setLineSpacing(0, 1.25f);
        Ui.put(p, toneNote, 44, 632, 272, 60);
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
        if (shouldShowRequestPermissionRationale(MUSIC))
            requestPermissions(new String[]{MUSIC}, 1);
        else startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, android.net.Uri.fromParts("package", getPackageName(), null)));
    }

    private boolean installed(String name) { return getPackageManager().getLaunchIntentForPackage(name) != null; }

    private void openApp(String name, String label) {
        Intent i = getPackageManager().getLaunchIntentForPackage(name);
        if (i == null) say(L.t("{0} todavía no está instalada.", label)); else startActivity(i);
    }

    private void view(String address) {
        try { startActivity(new Intent(Intent.ACTION_VIEW, android.net.Uri.parse(address))); }
        catch (android.content.ActivityNotFoundException e) { say(L.t("No hay una app para abrirlo.")); }
    }

    private void openStore(String name) { view("https://play.google.com/store/apps/details?id=" + name); }

    private void openGarden() {
        if (installed(Remote.GARDEN)) openLink(Remote.GARDEN); else view("https://radio.garden/");
    }

    private void openLink(String name) {
        if (!remote.supported()) {
            if (installed(name)) openApp(name, Remote.label(name)); else openStore(name);
            return;
        }
        linked = name;
        remote.look(name);
        if (page == LINK) showLink(); else go(LINK);
    }

    private void radioTo(int i) {
        if (radioSearch.getVisibility() == View.VISIBLE) hideRadioSearch();
        radioTab = i;
        picking = NOTHING;
        loadRadio();
    }

    private void pick(int what) { picking = what; loadRadio(); }

    private void hideRadioSearch() {
        hideKeyboard();
        radioSearch.setVisibility(View.GONE);
        radioSearch.setText("");
        main.removeCallbacks(radioLookup);
        radioTitle.setVisibility(View.VISIBLE);
        radioFind.set(Widgets.FIND, L.t("Buscar emisora"), Ui.LINE);
    }

    private void closeRadioSearch() { hideRadioSearch(); loadRadio(); }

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

    // ---- Ecualizador en pantalla ----

    /** Las bandas dependen de cada teléfono: se crean la primera vez que se abre. */
    private void openTone() {
        if (player == null) return;
        Tone t = player.tone();
        boolean works = t.open();
        if (works && faders.length != t.hz().length) {
            bands.removeAllViews();
            int n = t.hz().length;
            float step = 312f / n;
            curve = Ui.put(bands, new Widgets.Curve(this), 0, 24, 312, 216);
            faders = new Widgets.Fader[n];
            bandWords = new TextView[n];
            for (int i = 0; i < n; i++) {
                int band = i;
                bandWords[i] = Ui.put(bands, Ui.text(this, "", 13, 600, Ui.TEXT, Gravity.CENTER_HORIZONTAL), step * i, 0, step, 20);
                Widgets.Fader f = faders[i] = Ui.put(bands, new Widgets.Fader(this), step * i, 24, step, 216);
                f.setMax(t.high() - t.low());
                f.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
                    @Override public void onProgressChanged(SeekBar s, int v, boolean user) {
                        if (showingTone || player == null) return;
                        player.tone().level(band, v + player.tone().low());
                        showTone();
                    }
                    @Override public void onStartTrackingTouch(SeekBar s) { }
                    @Override public void onStopTrackingTouch(SeekBar s) { }
                });
                Ui.put(bands, Ui.text(this, Tuning.hz(t.hz()[i]), 12, 400, Ui.MUTED, Gravity.CENTER_HORIZONTAL), step * i, 246, step, 18);
            }
        }
        toneNote.setText(works ? L.t("Se aplica a tu música y a la radio de Alondra, no a Spotify.") : L.t("Este teléfono no ofrece ecualizador para otras apps."));
        toneSwitch.setEnabled(works);
        for (Button b : presets) b.setEnabled(works);
        bass.setEnabled(works && t.hasBass());
        showTone();
    }

    private void showTone() {
        if (player == null) return;
        Tone t = player.tone();
        toneOpen.setText(L.t("Ecualizador · {0}", L.t(t.on() ? t.name() : "Apagado")));
        if (page != TONE) return;
        showingTone = true;
        toneSwitch.setText(t.on() ? L.t("Encendido") : L.t("Apagado"));
        toneSwitch.setTextColor(t.on() ? Ui.ACCENT : Ui.MUTED);
        toneSwitch.setSelected(t.on());
        for (int i = 0; i < presets.length; i++) {
            Button b = presets[i];
            boolean chosen = t.on() && t.name().equals(Tuning.NAMES[i]);
            b.setSelected(chosen);
            b.setTextColor(chosen ? Ui.ACCENT : Ui.TEXT);
        }
        int[] levels = t.levels();
        float[] at = new float[faders.length];
        for (int i = 0; i < faders.length; i++) {
            faders[i].active = t.on();
            faders[i].setProgress(levels[i] - t.low());
            faders[i].invalidate();
            faders[i].setContentDescription(L.t("{0}, {1} decibelios", Tuning.hz(t.hz()[i]), levels[i]));
            bandWords[i].setText(levels[i] > 0 ? "+" + levels[i] : "" + levels[i]);
            at[i] = faders[i].getProgress() / Math.max(1f, faders[i].getMax());
        }
        if (curve != null) curve.show(at, t.on());
        bass.setProgress(t.bass() / 5);
        bassWord.setText(t.hasBass() ? L.t("{0} %", t.bass()) + " · " + L.t(Tuning.bassWord(t.bass())) : L.t("No disponible"));
        boolean risky = t.on() && Tuning.risky(levels, t.bass());
        toneWord.setText(!t.on() ? L.t("Apagado · sonido original") : L.t(t.name()) + " · " + L.t(Tuning.word(levels, t.bass())));
        toneWord.setTextColor(risky ? Ui.ACCENT : Ui.LINE);
        showingTone = false;
    }

    // ---- Radio y otras apps en pantalla ----

    private void loadRadio() {
        String wanted = radioSearch.getVisibility() == View.VISIBLE ? radioSearch.getText().toString().trim() : "";
        boolean searching = wanted.length() >= 2, choosing = !searching && picking != NOTHING;
        for (int i = 0; i < 3; i++) mark(radioTabs[i], !searching && i == radioTab);
        radioTitle.setText(!choosing ? L.t("Radio") : picking == GENRE ? L.t("Elige género") : picking == COUNTRY ? L.t("Elige país") : L.t("Elige zona"));
        boolean filters = !searching && !choosing && radioTab != FAVORITES;
        String genre = radio.genre(), country = radio.country(), zone = radio.zone();
        byGenre.setText(L.t(genre.isEmpty() ? "Todo género" : genre) + " ▾");
        byPlace.setText((country.isEmpty() ? L.t("Todo el mundo") : Radio.countryName(country)) + " ▾");
        byZone.setText((zone.isEmpty() ? L.t("Todos los Andes") : zone) + " ▾");
        byGenre.setVisibility(filters && radioTab == EXPLORE ? View.VISIBLE : View.GONE);
        byPlace.setVisibility(byGenre.getVisibility());
        byZone.setVisibility(filters && radioTab == ANDEAN ? View.VISIBLE : View.GONE);
        FrameLayout.LayoutParams place = (FrameLayout.LayoutParams) radioList.getLayoutParams();
        place.topMargin = Ui.px(filters ? 190 : 138);
        place.height = Ui.px(filters ? 468 : 520);
        radioList.requestLayout();
        int ask = ++radioAsk; // Una respuesta atrasada no debe pisar a la nueva.
        radioLoaded = false;
        if (choosing && picking != COUNTRY) { showChoices(picking == GENRE ? Radio.genres() : Radio.zones(), null); return; }
        if (!searching && !choosing && radioTab == FAVORITES) {
            showStations(radio.favorites(), null, L.t("Aún no tienes favoritas.\nToca el corazón mientras suena una emisora."));
            return;
        }
        radioList.setVisibility(View.GONE);
        radioRetry.setVisibility(View.GONE);
        radioEmpty.setVisibility(View.VISIBLE);
        radioEmpty.setText(choosing ? L.t("Buscando países…") : L.t("Buscando emisoras…"));
        if (choosing) { radio.countries((found, error) -> { if (ask == radioAsk) showChoices(found, error); }); return; }
        Radio.Result<List<Track>> done = (found, error) -> {
            if (ask == radioAsk) showStations(found, error, searching ? L.t("No encontré emisoras.\nPrueba con otra palabra.")
                    : L.t("No hay emisoras con esa combinación.\nPrueba otro género o lugar."));
        };
        if (searching) radio.search(wanted, done);
        else if (radioTab == ANDEAN) radio.andean(zone, done);
        else radio.explore(genre, country, done);
    }

    private void showChoices(List<Radio.Choice> found, String error) {
        choiceAdapter.items = found == null ? new ArrayList<>() : found;
        choiceAdapter.chosen = picking == GENRE ? radio.genre() : picking == COUNTRY ? radio.country() : radio.zone();
        showRadioList(choiceAdapter, error, L.t("No encontré opciones."));
    }

    private void showStations(List<Track> found, String error, String none) {
        stationAdapter.set(found == null ? new ArrayList<>() : found);
        showRadioList(stationAdapter, error, none);
    }

    private void showRadioList(BaseAdapter wanted, String error, String none) {
        radioLoaded = error == null;
        radioList.setAdapter(wanted);
        boolean nothing = wanted.getCount() == 0;
        radioList.setVisibility(nothing ? View.GONE : View.VISIBLE);
        radioEmpty.setVisibility(nothing ? View.VISIBLE : View.GONE);
        radioEmpty.setText(error != null ? error + "\n" + L.t("Revisa el Wi-Fi.") : none);
        radioRetry.setVisibility(error != null ? View.VISIBLE : View.GONE);
    }

    private void buildFixes(FrameLayout p) {
        Ui.put(p, new Widgets.Backdrop(this, Widgets.Backdrop.OCTAGON), 0, 0, 360, 760);
        Ui.put(p, new Widgets.Icon(this, Widgets.BACK, L.t("Volver"), Ui.LINE, 24, false), 18, 30, 48, 48).setOnClickListener(v -> onBackPressed());
        Ui.put(p, Ui.text(this, L.t("Mis correcciones"), 24, 600, Ui.LINE, Gravity.START), 68, 36, 260, 36);
        fixList = Ui.put(p, plainList(), 26, 92, 308, 490);
        fixList.setAdapter(fixAdapter);
        fixList.setOnItemClickListener((a, v, i, id) -> editFix(fixAdapter.items.get(i)));
        fixEmpty = Ui.text(this, L.t("Aún no tienes correcciones.\nCuando una sorpresa no suene a lo que dice, toca «No coincide»."), 15, 400, Ui.MUTED, Gravity.CENTER_HORIZONTAL);
        fixEmpty.setSingleLine(false);
        fixEmpty.setLineSpacing(0, 1.25f);
        Ui.put(p, fixEmpty, 44, 230, 272, 110);
        TextView note = Ui.text(this, L.t("Se comparte solo esta lista: emisoras y géneros. Nada de tu historial, y tú eliges a quién."), 13, 400, Ui.MUTED, Gravity.CENTER_HORIZONTAL);
        note.setSingleLine(false);
        note.setLineSpacing(0, 1.2f);
        Ui.put(p, note, 36, 592, 288, 56);
        shareFixes = Ui.put(p, Widgets.outline(this, L.t("Compartir"), true), 90, 664, 180, 44);
        shareFixes.setOnClickListener(v -> {
            List<Fixes.Fix> out = new ArrayList<>();
            for (Fixes.Fix f : fixAdapter.items) out.add(new Fixes.Fix(f.station, f.name, f.country.isEmpty() ? "" : Radio.countryName(f.country), f.expected, f.heard));
            startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain")
                    .putExtra(Intent.EXTRA_SUBJECT, L.t("Correcciones de Alondra")).putExtra(Intent.EXTRA_TEXT, Fixes.share(out)), L.t("Compartir correcciones")));
        });
    }

    private void showFixes() {
        fixAdapter.items = radio.journal().fixes();
        fixAdapter.notifyDataSetChanged();
        boolean none = fixAdapter.items.isEmpty();
        fixList.setVisibility(none ? View.GONE : View.VISIBLE);
        fixEmpty.setVisibility(none ? View.VISIBLE : View.GONE);
        enable(shareFixes, !none);
    }

    /** Decir qué sonaba es opcional; también se puede quitar la corrección. */
    private void editFix(Fixes.Fix f) {
        List<String> names = new ArrayList<>();
        List<String> shown = new ArrayList<>();
        names.add("");
        shown.add(L.t("No lo sé"));
        for (Compass.Genre g : Compass.genres()) if (!g.name.equals(f.expected)) { names.add(g.name); shown.add(L.t(g.name)); }
        new android.app.AlertDialog.Builder(this).setTitle(L.t("¿Qué sonaba en {0}?", f.name))
                .setItems(shown.toArray(new String[0]), (d, i) -> { radio.journal().heard(f.station, names.get(i)); showFixes(); })
                .setNeutralButton(L.t("Quitar corrección"), (d, w) -> { radio.journal().forgive(f.station); showFixes(); })
                .setNegativeButton(L.t("Cancelar"), null).show();
    }

    private void openSurprise() {
        surpriseWord.setText("");
        pickStart(false);
        radio.learnFavorites((ok, error) -> { if (page == SURPRISE) showSurprise(); });
    }

    private void pickStart(boolean open) {
        startAdapter.items = new ArrayList<>();
        startAdapter.items.add(new Radio.Choice("", L.t("Según lo que escucho"), ""));
        for (Compass.Genre g : Compass.genres()) startAdapter.items.add(new Radio.Choice(g.name, L.t(g.name), ""));
        startAdapter.chosen = radio.chosenStart();
        startAdapter.notifyDataSetChanged();
        startList.setVisibility(open ? View.VISIBLE : View.GONE);
        for (View v : new View[]{ways[0], ways[1], ways[2], surpriseWord, historyWord, clearHistory, openFixes}) v.setVisibility(open ? View.GONE : View.VISIBLE);
        showSurprise();
    }

    private void showSurprise() {
        String from = radio.start();
        boolean set = !from.isEmpty(), chosen = !radio.chosenStart().isEmpty();
        startWord.setText(!set ? L.t("Elige un género para empezar") : chosen ? L.t("Partimos del género que elegiste") : radio.journal().genres().isEmpty() ? L.t("Partimos de tus emisoras favoritas") : L.t("Partimos de lo que escuchas y tus favoritas"));
        startButton.setText(L.t(set ? from : "Elegir género") + " ▾");
        wayWords[0].setText(set ? L.t("Más {0}, en una emisora que no conoces", Compass.said(from)) : L.t("Tu género, en una emisora que no conoces"));
        List<String> kin = set ? Compass.kin(from) : null, far = set ? Compass.targets(from, Compass.FAR) : null;
        wayWords[1].setText(set ? L.t("Géneros emparentados: {0}", some(kin)) : L.t("Un género emparentado con el tuyo"));
        wayWords[2].setText(set ? L.t("Lo más lejano en el mapa: {0}", some(far)) : L.t("Lo más lejano en el mapa de géneros"));
        for (FrameLayout f : ways) enable(f, set && !surprising);
        int n = radio.journal().stations();
        historyWord.setText((n == 0 ? L.t("Una emisora cuenta tras 3 minutos de escucha.") : n == 1 ? L.t("1 emisora escuchada.") : L.t("{0} emisoras escuchadas.", n)) + "\n" + L.t("El historial se queda en este teléfono."));
        int off = radio.journal().rejected().size();
        openFixes.setText(off == 0 ? L.t("Correcciones") : L.t("Correcciones · {0}", off));
        enable(clearHistory, !radio.journal().isEmpty());
    }

    private static String some(List<String> names) { List<String> shown = new ArrayList<>(); for (String n : names.subList(0, Math.min(3, names.size()))) shown.add(L.t(n)); return String.join(", ", shown) + (names.size() > 3 ? "…" : ""); }

    private void surprise(int way) {
        String from = radio.start();
        if (surprising || from.isEmpty()) return;
        lastWay = way;
        surprising = true;
        int ask = ++surpriseAsk;
        surpriseWord.setText(L.t("Buscando una sorpresa…"));
        another.setText(L.t("Buscando…"));
        enable(another, false);
        enable(mismatch, false);
        showSurprise();
        radio.surprise(from, way, (found, error) -> {
            if (ask != surpriseAsk) return;
            surprising = false;
            another.setText(L.t("Otra sorpresa"));
            enable(another, true);
            enable(mismatch, true);
            boolean none = error != null || found.isEmpty();
            String problem = error != null ? error + " " + L.t("Revisa el Wi-Fi.") : L.t("No encontré emisoras. Prueba otro camino.");
            surpriseWord.setText(none ? problem : "");
            showSurprise();
            if (none) { if (page != SURPRISE) say(problem); return; }
            if (player == null || page != SURPRISE && page != NOW) return; // Se fue a hacer otra cosa.
            player.playSurprise(found);
            if (page == SURPRISE) openNow();
        });
    }

    private void showHeart(Track t) {
        boolean on = radio.isFavorite(t);
        heart.solid = on;
        heart.set(Widgets.HEART, on ? L.t("Quitar de Favoritas") : L.t("Guardar en Favoritas"), on ? Ui.ACCENT : Ui.MUTED);
    }

    private String linkWord(String app) { return !installed(app) ? L.t("Sin instalar") : !remote.supported() ? L.t("Abrir") : remote.playing(app) ? L.t("Suena ahora") : remote.allowed() ? L.t("Controlar") : L.t("Conectar"); }

    private void showLink() {
        spotifySub.setText(linkWord(Remote.SPOTIFY));
        youtubeSub.setText(linkWord(Remote.YOUTUBE));
        if (page != LINK) return;
        String name = Remote.label(linked);
        boolean here = installed(linked), allowed = remote.allowed(), has = here && allowed && remote.available();
        for (View v : new View[]{linkArtist, linkWhip, linkElapsed, linkTotal, linkPrevious, linkPlay, linkNext}) v.setVisibility(has ? View.VISIBLE : View.INVISIBLE);
        linkMessage.setVisibility(has ? View.INVISIBLE : View.VISIBLE);
        put(linkTitle, has ? remote.title() : name);
        linkAction.setText(!here ? L.t("Ver en Play Store") : !allowed ? L.t("Dar acceso") : L.t("Abrir {0}", name));
        linkMessage.setText(!here ? L.t("{0} no está instalada en este teléfono.", name)
                : !allowed ? L.t("Para ver y controlar lo que suena, Android pide activar «Alondra» en Acceso a notificaciones. Alondra no lee ni guarda tus notificaciones.")
                : L.t("Abre {0} y pon algo.\nAl volver aquí podrás controlarlo.", name));
        android.graphics.Bitmap cover = has ? remote.cover() : null;
        Object wanted = cover != null ? cover : linked;
        if (wanted != linkCover) {
            linkCover = wanted;
            if (cover != null) linkVitral.setCover(cover);
            else Art.load(this, Track.station(linked, name, "", "", ""), 640, b -> { if (linkCover == wanted) linkVitral.setCover(b); });
        }
        if (!has) return;
        String album = remote.album();
        put(linkArtist, remote.artist() + (album.isEmpty() ? "" : " · " + album));
        linkPlay.set(remote.playing());
        enable(linkPrevious, remote.can(android.media.session.PlaybackState.ACTION_SKIP_TO_PREVIOUS));
        enable(linkNext, remote.can(android.media.session.PlaybackState.ACTION_SKIP_TO_NEXT));
        linkWhip.setEnabled(remote.can(android.media.session.PlaybackState.ACTION_SEEK_TO));
        main.removeCallbacks(tick);
        tick.run();
    }

    private static void enable(View v, boolean on) { v.setEnabled(on); v.setAlpha(on ? 1 : .35f); }

    private void showLinkPosition() {
        long at = remote.position(), end = remote.duration();
        linkWhip.setVisibility(remote.available() && end > 0 ? View.VISIBLE : View.INVISIBLE);
        linkTotal.setText(end > 0 ? Track.time(end) : "");
        if (linkDragging) return;
        linkElapsed.setText(end > 0 ? Track.time(at) : L.t("En vivo"));
        linkWhip.setProgress(end <= 0 ? 0 : (int) (at * linkWhip.getMax() / end));
    }

    // ---- Datos en pantalla ----

    @Override public void onPlayerChanged() {
        if (player == null) return;
        Track t = player.current();
        boolean playing = player.isPlaying();
        homePlay.set(playing);
        nowPlay.set(playing);
        miniPlay.set(playing ? Widgets.PAUSE : Widgets.PLAY, playing ? L.t("Pausar") : L.t("Reproducir"), Ui.ACCENT);
        homeHint.setText(t == null ? L.t("Tu música") : t.live() ? L.t("Radio en vivo") : playing ? L.t("Suena ahora") : L.t("Seguir escuchando"));
        put(homeTitle, t == null ? L.t("Elige algo") : t.title);
        homeSub.setText(t == null ? L.t("o pulsa reproducir") : t.live() ? t.artist : t.album);
        homeCover.show(t);
        miniCover.show(t);
        mini.setVisibility(t == null ? View.INVISIBLE : View.VISIBLE);
        shuffle.set(Widgets.SHUFFLE, player.shuffle() ? L.t("Aleatorio, activado") : L.t("Aleatorio, desactivado"), player.shuffle() ? Ui.ACCENT : Ui.MUTED);
        int r = player.repeat();
        repeat.set(r == PlayQueue.REPEAT_ONE ? Widgets.REPEAT_ONE : Widgets.REPEAT,
                r == PlayQueue.REPEAT_OFF ? L.t("Repetir, desactivado") : r == PlayQueue.REPEAT_ALL ? L.t("Repetir todo") : L.t("Repetir esta canción"), r == PlayQueue.REPEAT_OFF ? Ui.MUTED : Ui.ACCENT);
        if (t != null) {
            boolean live = t.live();
            put(nowTitle, t.title);
            put(nowArtist, live ? t.artist : t.artist + " · " + t.album);
            put(miniTitle, t.title);
            for (View v : new View[]{whip, shuffle, repeat}) v.setVisibility(live ? View.INVISIBLE : View.VISIBLE);
            heart.setVisibility(live ? View.VISIBLE : View.INVISIBLE);
            if (live) showHeart(t);
            boolean surprise = !t.why.isEmpty();
            whyWord.setText(t.why);
            whyWord.setVisibility(surprise ? View.VISIBLE : View.GONE);
            another.setVisibility(surprise ? View.VISIBLE : View.GONE);
            mismatch.setVisibility(another.getVisibility());
            quality.setVisibility(surprise ? View.GONE : View.VISIBLE);
            route.setVisibility(quality.getVisibility());
            elapsed.setTranslationY(surprise ? Ui.px(10) : 0);
            if (nowId != t.id) {
                nowId = t.id;
                quality.setText(live ? t.album : "");
                vitral.setCover(null);
                Art.load(this, t, 640, b -> { if (nowId == t.id) vitral.setCover(b); });
                if (!live) describe(t);
            }
        }
        if (page == QUEUE) showQueue();
        songAdapter.notifyDataSetChanged();
        stationAdapter.notifyDataSetChanged();
        showTone();
        showOutput();
        main.removeCallbacks(tick);
        tick.run();
        String problem = player.takeError();
        if (problem != null) say(problem);
    }

    private void showPosition() {
        if (player == null || player.current() == null) return;
        if (player.live()) {
            String word = player.connecting() ? L.t("Conectando…") : player.isPlaying() ? L.t("En vivo") : L.t("En pausa");
            elapsed.setText(word);
            total.setText("");
            miniSub.setText(player.current().artist + " · " + word);
            return;
        }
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
                if (f.containsKey("bits-per-sample") && (name.equals("FLAC") || name.equals("WAV"))) text += " · " + f.getInteger("bits-per-sample") + " bits";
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
        libraryTitle.setText(open ? detail.title : L.t("Mi música"));
        ((FrameLayout.LayoutParams) libraryTitle.getLayoutParams()).leftMargin = Ui.px(open ? 68 : 32);
        ((FrameLayout.LayoutParams) libraryTitle.getLayoutParams()).width = Ui.px(open ? 218 : 250);
        libraryTitle.requestLayout();
        libraryTitle.setVisibility(searching ? View.GONE : View.VISIBLE);
        libraryBack.setVisibility(open ? View.VISIBLE : View.GONE);
        find.set(searching ? Widgets.CLOSE : Widgets.FIND, searching ? L.t("Cerrar búsqueda") : L.t("Buscar"), Ui.LINE);
        tabs.setVisibility(open || searching ? View.GONE : View.VISIBLE);
        detailActions.setVisibility(open ? View.VISIBLE : View.GONE);
        for (int i = 0; i < 4; i++) {
            mark(tabButtons[i], i == tab);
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
        empty.setText(!allowed() ? L.t("Alondra necesita permiso para ver la música guardada en este teléfono.")
                : !scanned ? L.t("Buscando música…")
                : searching && !library.songs.isEmpty() ? L.t("No hay canciones con ese nombre.")
                : L.t("Aún no hay música.\nCopia canciones a la carpeta Music del teléfono o a la microSD."));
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
            batteryWord.setText(L.t(plugged ? "{0} % · Conectada" : level < 15 ? "{0} % · Muy baja" : level < 30 ? "{0} % · Baja" : "{0} % · Bien", level));
            int color = level < 30 && !plugged ? Ui.ACCENT : Ui.LINE;
            batteryWord.setTextColor(color);
            batteryBar.set(level / 100f, color);
        }
        worker.execute(this::measureSpace); // Consultar el almacenamiento frena el cambio de pantalla.
        spotifySub.setText(linkWord(Remote.SPOTIFY));
        youtubeSub.setText(linkWord(Remote.YOUTUBE));
        AudioManager am = getSystemService(AudioManager.class);
        volume.setMax(am.getStreamMaxVolume(AudioManager.STREAM_MUSIC));
        volume.setProgress(am.getStreamVolume(AudioManager.STREAM_MUSIC));
        showVolume();
        showOutput();
    }

    private void measureSpace() {
        File card = null;
        for (File f : getExternalFilesDirs(null))
            if (f != null && Environment.isExternalStorageRemovable(f) && Environment.MEDIA_MOUNTED.equals(Environment.getExternalStorageState(f))) card = f;
        StatFs space = new StatFs((card == null ? Environment.getDataDirectory() : card).getPath());
        int used = (int) (100 - space.getAvailableBytes() * 100 / Math.max(1, space.getTotalBytes()));
        boolean inside = card == null;
        main.post(() -> showSpace(inside, used));
    }

    private void showSpace(boolean inside, int used) {
        storageName.setText(inside ? L.t("Memoria interna") : "microSD");
        storageWord.setText(L.t(used >= 95 ? "{0} % · Casi llena" : used >= 80 ? "{0} % · Poco espacio" : "{0} % · Con espacio", used));
        storageWord.setTextColor(used >= 80 ? Ui.ACCENT : Ui.LINE);
        storageBar.set(used / 100f, used >= 80 ? Ui.ACCENT : Ui.LINE);
    }

    private void showVolume() {
        int v = volume.getProgress() * 100 / Math.max(1, volume.getMax());
        volumeWord.setText(L.t(v == 0 ? "{0} % · Silencio" : v < 35 ? "{0} % · Bajo" : v <= 75 ? "{0} % · Normal" : "{0} % · Alto", v));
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
        String[] names = {L.t("DAC USB"), L.t("Conector de 3.5 mm"), "Bluetooth", L.t("Parlante del teléfono")};
        for (int i = 0; i < 4; i++) {
            outputWords[i].setText(i == now ? (real >= 0 ? L.t("En uso") : L.t("Lista")) : present[i] ? L.t("Conectada") : L.t("Sin conectar"));
            if (i == 3 && i != now) outputWords[i].setText(L.t("En espera"));
            outputWords[i].setTextColor(i == now ? Ui.OK : Ui.MUTED);
        }
        status.setText(L.t("Listo · {0}", names[now]));
        route.setText(L.t(real >= 0 ? "Suena por: {0}" : "Saldrá por: {0}", names[now]));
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

    private final class Choices extends BaseAdapter {
        List<Radio.Choice> items = new ArrayList<>();
        String chosen = "";
        @Override public int getCount() { return items.size(); }
        @Override public Object getItem(int i) { return items.get(i); }
        @Override public long getItemId(int i) { return i; }
        @Override public View getView(int i, View old, ViewGroup parent) {
            FrameLayout f = (FrameLayout) old;
            if (f == null) {
                f = new FrameLayout(MainActivity.this);
                Ui.put(f, Ui.text(MainActivity.this, "", 15, 600, Ui.TEXT, Gravity.START), 8, 13, 180, 22);
                Ui.put(f, Ui.text(MainActivity.this, "", 13, 400, Ui.MUTED, Gravity.END), 190, 14, 110, 20);
                f.setLayoutParams(new ListView.LayoutParams(-1, Ui.px(48)));
            }
            Radio.Choice c = items.get(i);
            boolean on = c.key.equals(chosen);
            ((TextView) f.getChildAt(0)).setText(c.label);
            ((TextView) f.getChildAt(0)).setTextColor(on ? Ui.ACCENT : Ui.TEXT);
            ((TextView) f.getChildAt(1)).setText(on ? L.t("Elegido") : c.detail);
            return f;
        }
    }

    private final class FixRows extends BaseAdapter {
        List<Fixes.Fix> items = new ArrayList<>();
        @Override public int getCount() { return items.size(); }
        @Override public Object getItem(int i) { return items.get(i); }
        @Override public long getItemId(int i) { return i; }
        @Override public View getView(int i, View old, ViewGroup parent) {
            FrameLayout f = (FrameLayout) old;
            if (f == null) {
                f = new FrameLayout(MainActivity.this);
                Ui.put(f, Ui.text(MainActivity.this, "", 15, 600, Ui.TEXT, Gravity.START), 8, 8, 292, 22);
                Ui.put(f, Ui.text(MainActivity.this, "", 13, 400, Ui.MUTED, Gravity.START), 8, 31, 292, 19);
                f.setLayoutParams(new ListView.LayoutParams(-1, Ui.px(58)));
            }
            Fixes.Fix x = items.get(i);
            ((TextView) f.getChildAt(0)).setText(x.name);
            ((TextView) f.getChildAt(1)).setText(x.heard.isEmpty() ? L.t("No era {0} · ¿qué sonaba?", Compass.said(x.expected)) : L.t("No era {0} · sonaba {1}", Compass.said(x.expected), Compass.said(x.heard)));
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
            ((TextView) f.getChildAt(1)).setText(current ? L.t("Suena ahora · {0}", t.artist + (t.live() && !t.album.isEmpty() ? " · " + t.album : "")) : t.artist + (t.live() && !t.album.isEmpty() ? " · " + t.album : ""));
            ((TextView) f.getChildAt(2)).setText(t.live() ? "" : Track.time(t.duration));
            int width = Ui.px(t.live() ? 292 : 232); // Las emisoras no muestran duración: el texto usa ese espacio.
            for (int k = 0; k < 2; k++) if (f.getChildAt(k).getLayoutParams().width != width) {
                f.getChildAt(k).getLayoutParams().width = width;
                f.getChildAt(k).requestLayout();
            }
            return f;
        }
    }
}
