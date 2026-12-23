-- Aufbewahrung der Spiele: 28 statt 14 Tage (sonst wäre die Auswertung nach zweiwöchigen Ferien
-- schon gelöscht). Gilt für neue Spiele; bestehende behalten ihr Löschdatum.
-- Der tägliche Aufräum-Job (private.cleanup_expired) richtet sich nach expires_at und bleibt gleich;
-- anonyme Konten löscht er erst, wenn kein Spiel mehr auf sie verweist.

alter table public.games
  alter column expires_at set default now() + interval '28 days';
