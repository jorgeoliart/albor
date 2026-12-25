package app.alondra;

public final class AndesTest {
    private static int good, bad;
    private static void check(String what, Object got, Object wanted) {
        if (java.util.Objects.equals(got, wanted)) good++; else { bad++; System.out.println("FALLA " + what + ": " + got + " en vez de " + wanted); }
    }
    private static String zone(String name, String state, String tags, double lat, double lon) {
        Andes.Zone z = Andes.zone(name, state, tags, lat, lon);
        return z == null ? null : z.name;
    }
    public static void main(String[] a) {
        double no = Double.NaN;
        check("quechua Apurimaq", zone("X", "Apurimaq", "", no, no), "Apurímac");
        check("quechua Hunin", zone("X", "Hunin", "", no, no), "Junín");
        check("Cuzco con z", zone("Radio Cuzco", "", "", no, no), "Cusco");
        check("ciudad en el nombre", zone("Radio Onda Popular (Juliaca)", "", "", no, no), "Puno");
        check("tilde", zone("X", "Áncash", "", no, no), "Áncash");
        check("la región manda", zone("Radio Cusco", "Lima", "", no, no), null);
        check("por ubicación", zone("X", "", "", -13.5, -71.95), "Cusco");
        check("Lima por ubicación", zone("X", "", "", -12.05, -77.04), null);
        check("sin datos", zone("Radio Uno", "", "pop", no, no), null);
        check("palabra completa", zone("Radio Opunopo", "", "", no, no), null);
        check("huayno", Andes.music("Radio PIRO", "cumbia,huayno", ""), true);
        check("andina con tilde", Andes.music("X", "música andina", ""), true);
        check("idioma quechua", Andes.music("X", "", "quechua"), true);
        check("folclore", Andes.music("X", "folclore", ""), true);
        check("religiosa con folk", Andes.music("El Sembrador", "bible,cristiana,folk", ""), false);
        check("rock", Andes.music("Panamericana", "rock", "spanish"), false);
        java.util.List<String[]> radios = java.util.Arrays.asList(new String[]{"Moda", "reggaeton,pop"}, new String[]{"Mucho", "a,b,c,d,e,f,reggae"},
                new String[]{"Irie FM", "reggae,dancehall"}, new String[]{"Reggae Plus", ""}, new String[]{"Raíces", "Roots Reggae"});
        StringBuilder order = new StringBuilder();
        for (String[] x : Andes.special(radios, java.util.Collections.singletonList("reggae"), x -> x[0], x -> x[1])) order.append(x[0]).append(";");
        check("reggae sin reggaetón", order.toString(), "Irie FM;Reggae Plus;Raíces;Mucho;");
        System.out.println(good + " bien, " + bad + " fallas (Andes)");
        if (bad > 0) System.exit(1);
    }
}
