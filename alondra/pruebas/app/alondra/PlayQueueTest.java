package app.alondra;

import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Random;

/** Prueba simple, sin bibliotecas: java -ea app.alondra.PlayQueueTest */
public final class PlayQueueTest {
    private static int ok, bad;
    private static void is(String what, Object got, Object want) {
        if (java.util.Objects.equals(got, want)) ok++;
        else { bad++; System.out.println("FALLA " + what + ": " + got + " en vez de " + want); }
    }
    public static void main(String[] a) {
        List<String> l = Arrays.asList("a", "b", "c", "d", "e");
        PlayQueue<String> q = new PlayQueue<>(new Random(7));
        is("vacia", q.current(), null); is("vacia sig", q.nextIndex(false), -1); is("vacia ant", q.previousIndex(), -1);
        q.setShuffle(true); q.setShuffle(false); q.set(java.util.Collections.emptyList(), 3); is("sin temas", q.index(), -1);
        q.set(l, 2); is("inicio", q.current(), "c"); is("sig", q.nextIndex(true), 3); is("ant", q.previousIndex(), 1);
        q.set(l, 99); is("limite", q.current(), "e"); is("fin", q.nextIndex(true), -1); is("fin manual", q.nextIndex(false), -1);
        is("rep todo", q.cycleRepeat(), PlayQueue.REPEAT_ALL); is("vuelve", q.nextIndex(true), 0);
        q.jump(0); is("ant circular", q.previousIndex(), 4);
        q.cycleRepeat(); is("rep una", q.nextIndex(true), 0); is("rep una manual", q.nextIndex(false), 1);
        q.jump(4); is("rep una manual fin", q.nextIndex(false), 0); q.cycleRepeat(); is("rep no", q.repeat(), PlayQueue.REPEAT_OFF);
        q.jump(0); is("ant al inicio", q.previousIndex(), 0); q.jump(50); is("salto invalido", q.index(), 0);
        q.jump(3); q.setShuffle(true); is("mezcla conserva actual", q.current(), "d"); is("mezcla al inicio", q.index(), 0);
        is("mezcla completa", new HashSet<>(q.items()), new HashSet<>(l)); is("mezcla tamano", q.items().size(), 5);
        q.jump(2); String now = q.current(); q.setShuffle(false); is("orden original", q.items(), l); is("sigue la actual", q.current(), now);
        q.setShuffle(true); q.set(l, 1); is("lista nueva mezclada", q.current(), "b"); is("lista nueva inicio", q.index(), 0);
        q.restore(Arrays.asList("x", "y"), 1, false, 1); is("restaura", q.current(), "y"); is("restaura rep", q.nextIndex(true), 0);
        is("no toca la lista", l, Arrays.asList("a", "b", "c", "d", "e"));
        System.out.println(ok + " bien, " + bad + " fallas");
        if (bad > 0) System.exit(1);
    }
}
