-- Tabellenrechte ausdrücklich vergeben.
-- Neuere Supabase-Projekte geben anon/authenticated keine Standardrechte auf neue Tabellen
-- (Fehler 42501 „permission denied for table quizzes“). Wer welche Zeilen sieht und ändert,
-- regeln weiterhin die RLS-Richtlinien; hier wird nur festgelegt, welche Befehle überhaupt
-- erlaubt sind. Nicht angemeldete Besucher (anon) bekommen keine Tabellenrechte.

-- Quizze und Team-Listen: Lehrkraft verwaltet eigene (RLS: nur Besitzer)
grant select, insert, update, delete on public.quizzes, public.team_presets to authenticated;

-- Spiele: anlegen nur über create_game; Lehrkraft ändert/löscht eigene, SuS lesen ihr Spiel
grant select, update, delete on public.games to authenticated;

-- Teams und Kürzel-Liste: Lehrkraft verwaltet; SuS lesen Teams ihres Spiels
grant select, insert, update, delete on public.teams, public.roster to authenticated;

-- Spieler: Beitritt nur über join_game; Lehrkraft kann entfernen/umbenennen
grant select, update, delete on public.players to authenticated;

-- Antworten: schreiben nur über submit_answer bzw. apply_results
grant select on public.answers to authenticated;

-- Server-Rolle (z. B. Supabase-Dashboard, Aufräum-Job)
grant all on public.quizzes, public.team_presets, public.games, public.teams, public.roster,
  public.players, public.answers to service_role;
