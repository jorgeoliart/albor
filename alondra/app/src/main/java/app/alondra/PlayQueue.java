package app.alondra;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Random;

/** Cola de reproducción. Java puro, sin Android, para poder probarla en la PC. */
final class PlayQueue<T> {
    static final int REPEAT_OFF = 0, REPEAT_ALL = 1, REPEAT_ONE = 2;

    private final Random random;
    private List<T> original = new ArrayList<>();
    private List<T> order = new ArrayList<>();
    private int index = -1;
    private boolean shuffle;
    private int repeat = REPEAT_OFF;

    PlayQueue(Random random) { this.random = random; }

    void set(List<T> items, int start) {
        original = new ArrayList<>(items);
        order = new ArrayList<>(items);
        index = items.isEmpty() ? -1 : Math.max(0, Math.min(start, items.size() - 1));
        if (shuffle) shuffleKeepingCurrent();
    }

    /** Recupera una cola guardada, que ya viene en su orden final. */
    void restore(List<T> savedOrder, int start, boolean shuffled, int repeatMode) {
        original = new ArrayList<>(savedOrder);
        order = new ArrayList<>(savedOrder);
        index = savedOrder.isEmpty() ? -1 : Math.max(0, Math.min(start, savedOrder.size() - 1));
        shuffle = shuffled;
        repeat = repeatMode;
    }

    T current() { return index < 0 ? null : order.get(index); }
    T at(int i) { return i < 0 || i >= order.size() ? null : order.get(i); }
    List<T> items() { return Collections.unmodifiableList(order); }
    int index() { return index; }
    boolean isEmpty() { return order.isEmpty(); }
    boolean shuffle() { return shuffle; }
    int repeat() { return repeat; }

    void jump(int i) { if (i >= 0 && i < order.size()) index = i; }

    /** Posición siguiente o -1 si la música debe terminar. {@code auto}: acabó la canción sola. */
    int nextIndex(boolean auto) {
        if (index < 0) return -1;
        if (auto && repeat == REPEAT_ONE) return index;
        if (index + 1 < order.size()) return index + 1;
        return repeat == REPEAT_ALL || (!auto && repeat == REPEAT_ONE) ? 0 : -1;
    }

    int previousIndex() {
        if (index < 0) return -1;
        if (index > 0) return index - 1;
        return repeat == REPEAT_OFF ? 0 : order.size() - 1;
    }

    int cycleRepeat() { return repeat = (repeat + 1) % 3; }

    void setShuffle(boolean on) {
        if (on == shuffle) return;
        shuffle = on;
        if (index < 0) return;
        if (on) {
            shuffleKeepingCurrent();
        } else {
            T now = current();
            order = new ArrayList<>(original);
            index = Math.max(0, order.indexOf(now));
        }
    }

    private void shuffleKeepingCurrent() {
        if (index < 0) return;
        T now = order.remove(index);
        Collections.shuffle(order, random);
        order.add(0, now);
        index = 0;
    }
}
